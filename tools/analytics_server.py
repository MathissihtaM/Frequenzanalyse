"""Local Analytics server with Matplotlib SVG and PNG output."""
from projektpfade import ROOT as PROJECT_ROOT
from http.server import BaseHTTPRequestHandler, SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from io import BytesIO
from threading import Lock
import json
import numpy as np
import matplotlib
matplotlib.use("Agg")
from matplotlib.figure import Figure
from matplotlib import rc_context

ROOT = PROJECT_ROOT / "editor/web/out"
RENDER_LOCK = Lock()


def values(rows, key):
    return np.array([row.get(key) for row in rows], dtype=float)


def time_chart(fig, ax, data):
    rows = data["rows"]
    x = values(rows, "t")
    axes = {}
    bases = {}
    for series in data["series"]:
        unit = series["unit"]
        if unit not in axes:
            axis = ax if not axes else ax.twinx()
            if len(axes) > 1:
                axis.spines["right"].set_position(("outward", 46 * (len(axes) - 1)))
            axes[unit] = axis
            axis.set_ylabel(unit)
        axis = axes[unit]
        key, color = series["key"], series["color"]
        y = values(rows, key)
        for pct in sorted(data["bands"], reverse=True):
            axis.fill_between(x, values(rows, f"{key}_ci{pct}_lo"), values(rows, f"{key}_ci{pct}_hi"), color=color, alpha=.13)
        if data["median"]:
            axis.plot(x, values(rows, key + "_median"), "--", color=color, lw=1)
        style = dict(color=color, label=series["label"])
        if data["type"] == "bar":
            width = np.median(np.diff(np.unique(x))) if len(np.unique(x)) > 1 else 900000
            n=len(data["series"])
            slot=data["series"].index(series)
            axis.bar(x+(slot-(n-1)/2)*width*.8/n, y, width=width*.8/n, **style)
        elif data["type"] in ("area", "stack"):
            base = bases.get(unit, np.zeros(len(y))) if data["type"] == "stack" else np.zeros(len(y))
            axis.fill_between(x, base, base+y, alpha=.44, **style)
            axis.plot(x, base+y, color=color, lw=.9)
            bases[unit] = base + y
        else:
            axis.plot(x, y, lw=1.15, **style)
    ticks = data["ticks"]
    ax.set_xticks([t[0] for t in ticks], [t[1] for t in ticks], fontsize=8)
    ax.set_xlim(data["domain"])
    handles, labels = [], []
    for axis in axes.values():
        h, l = axis.get_legend_handles_labels()
        handles.extend(h)
        labels.extend(l)
    if handles:
        fig.legend(handles, labels, loc="outside upper center", ncols=min(4,len(handles)), frameon=False, fontsize=8)


def render(data, fmt):
    with RENDER_LOCK, rc_context({"text.usetex":False,"text.parse_math":False,"svg.fonttype":"none","axes.spines.top":False,"font.size":9,"axes.edgecolor":"#9ea9aa"}):
        fig = Figure(figsize=(max(4,min(18,data.get("width",900)/96)),4.6), layout="constrained")
        mode = data["mode"]
        ax = fig.add_subplot(projection="3d" if mode=="xyz" else None)
        if mode in ("xy","xyz"):
            pts=data["points"]
            x,y=values(pts,"x"),values(pts,"y")
            if mode=="xyz":
                grid=data["grid"]
                gx,gy=np.meshgrid(grid["xGrid"],grid["yGrid"])
                ax.plot_surface(gx,gy,np.array(grid["zGrid"],dtype=float),color="#438c80",alpha=.47,linewidth=0)
                ax.scatter(x,y,values(pts,"z"),s=3,color="#344f66",alpha=.45)
                ax.set_zlabel(data["labels"][2])
                ax.view_init(data.get("elevation",25),data.get("angle",-60))
                if data.get("ranges"):
                    ax.set_zlim(data["ranges"]["zDomain"])
            else:
                ax.scatter(x,y,s=8,color="#27695f",alpha=.45,linewidths=0)
                for line in data.get("fits",[]):
                    ax.plot(values(line,"x"),values(line,"y"),"--" if data.get("curve") else "-",color="#ae583b",lw=1.8)
            ax.set_xlabel(data["labels"][0])
            ax.set_ylabel(data["labels"][1])
            if data.get("ranges"):
                ax.set_xlim(data["ranges"]["xDomain"])
                ax.set_ylim(data["ranges"]["yDomain"])
        else:
            time_chart(fig,ax,data)
        if mode!="xyz":
            ax.set_axisbelow(True)
            ax.grid(axis="y",color="#dce1df",lw=.6)
        # Fractions refer to the unzoomed data limits, independently for each Y axis.
        view = data.get("view", [0, 1, 0, 1])
        def limits(pair, fractions):
            lo, hi = pair
            return [lo + (hi-lo)*v for v in fractions]
        ax.set_xlim(limits(ax.get_xlim(), view[:2]))
        for axis in fig.axes:
            axis.set_ylim(limits(axis.get_ylim(), view[2:]))
        if mode == "xyz":
            ax.set_zlim(limits(ax.get_zlim(), view[2:]))
        buf=BytesIO()
        fig.savefig(buf,format="svg" if fmt=="interactive" else fmt,dpi=160)
        if fmt != "interactive":
            return buf.getvalue()
        left,bottom,width,height=ax.get_position().bounds
        info=dict(svg=buf.getvalue().decode(), box=[left,1-bottom-height,width,height],
                  x=ax.get_xlim(),y=ax.get_ylim())
        if mode == "xyz":
            from mpl_toolkits.mplot3d import proj3d
            px,py,_=proj3d.proj_transform(x,y,values(pts,"z"),ax.get_proj())
            projected=fig.transFigure.inverted().transform(ax.transData.transform(np.column_stack([px,py])))
            projected[:,1]=1-projected[:,1]
            info["projected"]=projected.round(6).tolist()
        return json.dumps(info,allow_nan=False).encode()



class AnalyticsHandler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(ROOT),**kwargs)

    def do_POST(self):
        fmt=self.path.removeprefix("/render/")
        if fmt not in ("svg","png","interactive") or self.headers.get("Content-Type")!="application/json":
            return self.send_error(400)
        size=int(self.headers.get("Content-Length","0"))
        if not 0<size<=8_000_000:
            return self.send_error(413)
        try:
            body=render(json.loads(self.rfile.read(size)),fmt)
        except (ValueError,TypeError,KeyError,IndexError) as err:
            return self.send_error(422,str(err))
        self.send_response(200)
        self.send_header("Content-Type",{"svg":"image/svg+xml","png":"image/png","interactive":"application/json"}[fmt])
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except ConnectionError:
            pass


if __name__=="__main__":
    ThreadingHTTPServer(("127.0.0.1",8766),AnalyticsHandler).serve_forever()
