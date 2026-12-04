"use client";
import "@/lib/i18n/ns/explorer";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import Icon from "@/components/ui/Icon";
import { formatOperatorChip } from "@/components/explorer/operator-display";
import type { ExplorerPipelineStep } from "@/lib/explorer-types";
import {
  getOperatorById,
  RECURRING_TIME_FILTER,
  recurringTimeSettings,
  clockTime,
  weekdays,
  OPERATOR_LIST,
  type OperatorParamDef,
} from "@/lib/operator-registry";
import { localizeOperatorDef, OPERATOR_PICKER_GROUP_KEYS } from "@/lib/i18n/explorer-operators";
import { useTranslations } from "@/lib/i18n/locale-context";

type Props = {
  step: ExplorerPipelineStep;
  allowBlockSlope: boolean;
  disabled?: boolean;
  editing?: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onChange: (step: ExplorerPipelineStep) => void;
  onRemove: () => void;
};

function computePanelPosition(anchor: DOMRect, panelWidth: number, panelHeight: number): { top: number; left: number } {
  const gap = 6;
  const margin = 8;
  const vw = window.innerWidth;

  const below = anchor.bottom + gap;
  const top = below + panelHeight <= window.innerHeight - margin
    ? below
    : Math.max(margin, anchor.top - gap - panelHeight);
  let left = anchor.left;

  if (left + panelWidth > vw - margin) {
    left = Math.max(margin, anchor.right - panelWidth);
  }
  if (left < margin) left = margin;

  return { top, left };
}

export default function OperatorChip({
  allowBlockSlope,
  step,
  disabled,
  editing,
  onStartEdit,
  onCancelEdit,
  onChange,
  onRemove,
}: Props) {
  const t = useTranslations();
  const def = getOperatorById(step.operatorId) ?? OPERATOR_LIST[0]!;
  const localized = localizeOperatorDef(def, t);
  const { shortLabel, paramText, label } = formatOperatorChip(def, step, t);
  const chipRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [portalContainer, setPortalContainer] = useState<Element | null>(null);
  const [panelPos, setPanelPos] = useState<{ top: number; left: number } | null>(null);

  const updatePanelPos = useCallback(() => {
    const chip = chipRef.current;
    if (!chip) return;
    setPortalContainer(chip.closest('[role="dialog"]') ?? document.body);
    const anchor = chip.getBoundingClientRect();
    const panel = panelRef.current;
    const panelWidth = panel?.offsetWidth ?? 360;
    const panelHeight = panel?.offsetHeight ?? 0;
    setPanelPos(computePanelPosition(anchor, panelWidth, panelHeight));
  }, []);

  useLayoutEffect(() => {
    if (!editing) return;
    updatePanelPos();
    const panel = panelRef.current;
    if (!panel) return;
    const observer = new ResizeObserver(() => updatePanelPos());
    observer.observe(panel);
    const onLayout = () => updatePanelPos();
    window.addEventListener("resize", onLayout);
    window.addEventListener("scroll", onLayout, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", onLayout);
      window.removeEventListener("scroll", onLayout, true);
    };
  }, [editing, updatePanelPos, portalContainer]);

  useEffect(() => {
    if (!editing) return;
    const onDoc = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (chipRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      onCancelEdit();
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopImmediatePropagation(); onCancelEdit(); }
    };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [editing, onCancelEdit]);

  const editPanel = editing ? (
    <div
      ref={panelRef}
      className="variable-operator-panel z-[60] max-h-[min(65dvh,480px)] w-[min(22.5rem,calc(100vw-2rem))] overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-lg)]"
      style={
        panelPos
          ? {
              position: "fixed",
              top: panelPos.top,
              left: panelPos.left,
            }
          : { position: "fixed", top: -9999, left: -9999, visibility: "hidden" as const }
      }
    >
      <p className="mb-2 text-[10px] font-medium uppercase tracking-wide text-[var(--fg-subtle)]">
        {t("explorer.operator")}
      </p>
      <div className="mb-2 grid grid-cols-2 gap-x-3 gap-y-2.5">
        {OPERATOR_PICKER_GROUP_KEYS.map((group) => (
          <div key={group.labelKey} className="min-w-0">
            <p className="text-[10px] font-medium text-[var(--fg-muted)]">{t(group.labelKey)}</p>
            <ul className="mt-1 flex flex-col gap-0.5 border-l border-[var(--border-default)] pl-2.5">
              {group.operatorIds.map((operatorId) => {
                if (operatorId === "quarter_hour_slope" && !allowBlockSlope) return null;
                const op = getOperatorById(operatorId);
                if (!op) return null;
                const locOp = localizeOperatorDef(op, t);
                const active = op.id === step.operatorId;
                return (
                  <li key={op.id}>
                    <button
                      type="button"
                      disabled={disabled}
                      title={locOp.description}
                      onClick={() =>
                        onChange({
                          operatorId: op.id,
                          params: Object.fromEntries(op.params.map((p) => [p.id, p.default])),
                        })
                      }
                      className={`w-full rounded-[var(--radius-sm)] px-1.5 py-1 text-left text-[11px] leading-snug transition-colors ${
                        active
                          ? "bg-[var(--bg-hover)] font-medium text-[var(--fg-strong)]"
                          : "text-[var(--fg-default)] hover:bg-[var(--bg-hover)]"
                      }`}
                    >
                      {locOp.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {step.operatorId === RECURRING_TIME_FILTER ? (
        <TimeWindowFields params={step.params} disabled={disabled}
          onChange={(id, value) => onChange({ ...step, params: { ...step.params, [id]: value } })} />
      ) : localized.params.length > 0 ? (
        <div className="flex flex-wrap gap-2 border-t border-[var(--border-default)] pt-2 pl-0.5">
          {localized.params.map((p) => (
            <ParamField
              key={step.operatorId + p.id}
              param={p}
              value={step.params[p.id] ?? p.default}
              disabled={disabled}
              onChange={(v) =>
                onChange({
                  ...step,
                  params: { ...step.params, [p.id]: v },
                })
              }
            />
          ))}
        </div>
      ) : null}
    </div>
  ) : null;

  return (
    <span className="relative inline-flex">
      <span
        ref={chipRef}
        className="variable-operator-chip inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] py-1 pl-2.5 pr-1 text-xs"
      >
        <button
          type="button"
          disabled={disabled}
          title={label}
          onClick={onStartEdit}
          className="inline-flex items-baseline gap-1 border-0 bg-transparent p-0 font-sans text-[var(--fg-default)] hover:text-[var(--fg-strong)] disabled:opacity-40"
        >
          <span className="font-mono font-medium">{shortLabel}</span>
          {paramText ? <span className="text-[var(--fg-subtle)]">({paramText})</span> : null}
        </button>
        <button
          type="button"
          disabled={disabled}
          title={t("explorer.removeStep")}
          onClick={onRemove}
          className="grid h-[18px] w-[18px] place-items-center rounded-full border-0 bg-transparent text-[var(--fg-faint)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-muted)] disabled:opacity-40"
        >
          <Icon name="close" size={9} strokeWidth={2} />
        </button>
      </span>

      {portalContainer && editPanel ? createPortal(editPanel, portalContainer) : null}
    </span>
  );
}

function ParamField({
  param,
  value,
  disabled,
  onChange,
}: {
  param: OperatorParamDef & { label?: string };
  value: number;
  disabled?: boolean;
  onChange: (v: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(String(value));
  }, [value]);
  return (
    <label className="flex min-w-[5.5rem] flex-col gap-0.5 text-[10px] text-[var(--fg-muted)]">
      {param.label ?? param.id}
      <input
        type="text"
        inputMode="decimal"
        className="w-full rounded-[var(--radius-md)] border border-[var(--border-input)] bg-[var(--bg-surface)] px-1.5 py-1 font-mono text-xs tabular-nums text-[var(--fg-default)]"
        value={draft}
        disabled={disabled}
        onChange={(e) => {
          const text = e.target.value;
          setDraft(text);
          const v = text.trim() === "" ? NaN : Number(text.replace(",", "."));
          if (Number.isFinite(v) && (param.min == null || v >= param.min) && (param.max == null || v <= param.max)) onChange(v);
        }}
        onFocus={() => { focused.current = true; }}
        onBlur={() => { focused.current = false; setDraft(String(value)); }}
      />
    </label>
  );
}

function TimeWindowFields({ params, disabled, onChange }: {
  params: Record<string, number>;
  disabled?: boolean;
  onChange: (id: string, value: number) => void;
}) {
  const settings = recurringTimeSettings(params);
  const control = "rounded border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-1 text-[var(--fg-default)]";
  return (
    <div className="space-y-2 border-t border-[var(--border-default)] pt-2 text-xs">
      <label className="flex items-center justify-between gap-2">
        Wiederholung
        <select className={control} disabled={disabled} value={Number(settings.weekly)}
          onChange={event => onChange("weekly", Number(event.target.value))}>
          <option value={0}>Täglich</option>
          <option value={1}>Wöchentlich</option>
        </select>
      </label>
      {(["start", "end"] as const).map(bound => {
        const label = bound === "start" ? "Von" : "Bis";
        return (
          <div key={bound} className="flex items-center justify-between gap-2">
            <span>{label}</span>
            <div className="flex gap-2">
              {settings.weekly && (
                <select aria-label={label + " · Wochentag"} className={control} disabled={disabled}
                  value={settings[bound + "Day" as "startDay" | "endDay"]}
                  onChange={event => onChange(bound + "Day", Number(event.target.value))}>
                  {weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}
                </select>
              )}
              <input aria-label={label + " · Uhrzeit"} className={control} disabled={disabled}
                type="time" value={clockTime(settings[bound + "Time" as "startTime" | "endTime"])}
                onChange={event => {
                  if (!event.target.value) return;
                  const [hours, minutes] = event.target.value.split(":").map(Number);
                  onChange(bound + "Time", hours * 60 + minutes);
                }} />
            </div>
          </div>
        );
      })}
      <p className="text-[var(--fg-subtle)]">Deutsche Ortszeit. Gleiche Grenzen wählen den ganzen Zeitraum.</p>
    </div>
  );
}
