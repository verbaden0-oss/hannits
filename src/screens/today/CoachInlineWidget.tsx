import type { BridgeAction, ChatWidgetSpec } from '../../engine/coach/bridges'
import { BarrierChecklistWidget } from './widgets/BarrierChecklistWidget'
import { DecisionMatrixWidget } from './widgets/DecisionMatrixWidget'
import { ReframeSliderWidget } from './widgets/ReframeSliderWidget'
import { RngSimulatorWidget } from './widgets/RngSimulatorWidget'
import { UrgeWaveWidget } from './widgets/UrgeWaveWidget'

export interface CoachInlineWidgetProps {
  widget: ChatWidgetSpec
  existingBarriers: readonly string[]
  onApplyAction: (action: BridgeAction) => Promise<boolean>
}

export function CoachInlineWidget({
  widget,
  existingBarriers,
  onApplyAction,
}: CoachInlineWidgetProps) {
  switch (widget.kind) {
    case 'reframe_slider':
      return <ReframeSliderWidget spec={widget} onApplyAction={onApplyAction} />
    case 'rng_simulator':
      return <RngSimulatorWidget spec={widget} onApplyAction={onApplyAction} />
    case 'urge_wave':
      return <UrgeWaveWidget spec={widget} onApplyAction={onApplyAction} />
    case 'barrier_checklist':
      return (
        <BarrierChecklistWidget
          spec={widget}
          existingBarriers={existingBarriers}
          onApplyAction={onApplyAction}
        />
      )
    case 'decision_matrix':
      return <DecisionMatrixWidget spec={widget} />
  }
}
