"use client";
import "@/lib/i18n/ns/explorer";

import Icon from "@/components/ui/Icon";
import IconButton from "@/components/ui/IconButton";
import OperatorChip from "@/components/explorer/OperatorChip";
import InfoTooltip from "@/components/InfoTooltip";
import type { DataSourceInfo } from "@/lib/data-source-info";
import type { ExplorerPipelineStep } from "@/lib/explorer-types";
import { ENTSOE_CATALOG } from "@/lib/entsoe-catalog";
import { catalogEntryById } from "@/lib/catalog-zone";
import { explorerSourceKey } from "@/lib/explorer-source-key";
import { getCatalogDisplayLabel } from "@/lib/i18n/catalog-labels";
import { useLocale, useTranslations } from "@/lib/i18n/locale-context";
import { defaultParamValues, OPERATOR_LIST } from "@/lib/operator-registry";

const DEFAULT_NEW_OP = OPERATOR_LIST.find((o) => o.id === "rolling_mean") ?? OPERATOR_LIST[0]!;

type Props = {
  slot: string;
  showSlot?: boolean;
  catalogId: string;
  zone?: string;
  pipeline: ExplorerPipelineStep[];
  blobDisplayLabelByCatalogId?: Record<string, string>;
  catalogInfo?: DataSourceInfo | null;
  disabled?: boolean;
  editingStepIndex: number | null;
  onEditingStepIndexChange: (index: number | null) => void;
  onChangeCatalog: () => void;
  onChangePipeline: (steps: ExplorerPipelineStep[]) => void;
  onRemove: () => void;
  canRemove: boolean;
};

export default function SourceRow({
  slot,
  showSlot = false,
  catalogId,
  zone,
  pipeline,
  blobDisplayLabelByCatalogId,
  catalogInfo,
  disabled,
  editingStepIndex,
  onEditingStepIndexChange,
  onChangeCatalog,
  onChangePipeline,
  onRemove,
  canRemove,
}: Props) {
  const t = useTranslations();
  const { locale } = useLocale();
  const entry = catalogId ? catalogEntryById(ENTSOE_CATALOG, catalogId, zone) : undefined;
  const sourceLabel = entry
    ? getCatalogDisplayLabel(
        entry,
        locale,
        blobDisplayLabelByCatalogId?.[explorerSourceKey(catalogId ?? "", zone)],
      )
    : catalogId ?? "—";
  const sourceUnit = entry?.unit;

  return (
    <div className="variable-source-card">
      <div className="variable-source-heading">
        <div className="variable-source-summary">
        <button
          type="button"
          disabled={disabled}
          onClick={onChangeCatalog}
          className="variable-source-pick"
        >
          <span>{sourceLabel}</span>
          <Icon name="chevron" size={14} />
        </button>
        <div className="variable-source-meta">
          {showSlot ? <code className="variable-source-slot">{slot}</code> : null}
          {sourceUnit ? (
            <span>
              {sourceUnit}
            </span>
          ) : null}
        </div>
        </div>

        {catalogInfo ? (
          <InfoTooltip info={catalogInfo} note={sourceUnit ? `${t("explorer.catalogColumnUnit")}: ${sourceUnit}` : undefined} size="compact" placement="above-end" popoverClassName="explorer-source-tooltip" />
        ) : null}
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          const d = DEFAULT_NEW_OP;
          onChangePipeline([...pipeline, { operatorId: d.id, params: defaultParamValues(d) }]);
          onEditingStepIndexChange(pipeline.length);
        }}
        className="variable-source-add-operator"
      >
        <Icon name="plus" size={14} />
        {t("explorer.addOperator")}
      </button>

      {pipeline.length > 0 && <div className="variable-source-pipeline">
        {pipeline.map((step, si) => (
          <span key={si} className="inline-flex items-center gap-1">
            <span className="text-[11px] text-[var(--fg-faint)]" aria-hidden>
              ▸
            </span>
            <OperatorChip
              allowBlockSlope={si === 0}
              step={step}
              disabled={disabled}
              editing={editingStepIndex === si}
              onStartEdit={() => onEditingStepIndexChange(si)}
              onCancelEdit={() => onEditingStepIndexChange(null)}
              onChange={(next) => {
                const updated = pipeline.slice();
                updated[si] = next;
                onChangePipeline(updated);
              }}
              onRemove={() => {
                onEditingStepIndexChange(null);
                onChangePipeline(pipeline.filter((_, j) => j !== si));
              }}
            />
          </span>
        ))}

      </div>}

      {canRemove ? (
        <span className="variable-source-remove">
          <IconButton icon="close" label={t("explorer.removeSource")} onClick={onRemove} disabled={disabled} />
        </span>
      ) : null}
    </div>
  );
}
