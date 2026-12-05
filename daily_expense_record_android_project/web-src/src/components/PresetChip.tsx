import React, {useRef, useState} from 'react';
import {QuickPreset} from '../types';
import {formatCurrency} from '../utils/storage';

interface PresetChipProps {
  preset: QuickPreset;
  privacyHidden: boolean;
  onQuickLog: () => void;
  onLongPressEdit: () => void;
}

export const PresetChip: React.FC<PresetChipProps> = ({
  preset,
  privacyHidden,
  onQuickLog,
  onLongPressEdit,
}) => {
  const [pressing, setPressing] = useState(false);
  const timerRef = useRef<number | null>(null);
  const stateRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    moved: false,
    longPressed: false,
    suppressClickUntil: 0,
  });

  const clearPress = (markCancelled = false) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setPressing(false);
    stateRef.current.active = false;
    stateRef.current.pointerId = -1;
    if (markCancelled) {
      stateRef.current.moved = true;
      stateRef.current.suppressClickUntil = Date.now() + 450;
    }
  };

  const triggerLongPress = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setPressing(false);
    const already = stateRef.current.longPressed;
    stateRef.current.longPressed = true;
    stateRef.current.active = false;
    stateRef.current.suppressClickUntil = Date.now() + 800;
    if (!already) {
      if (navigator.vibrate) navigator.vibrate(35);
      onLongPressEdit();
    }
  };

  return (
    <button
      type="button"
      className={`preset-chip ${pressing ? 'pressing' : ''}`}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        clearPress(false);
        stateRef.current.active = true;
        stateRef.current.pointerId = e.pointerId;
        stateRef.current.startX = e.clientX;
        stateRef.current.startY = e.clientY;
        stateRef.current.moved = false;
        stateRef.current.longPressed = false;
        setPressing(true);

        timerRef.current = window.setTimeout(() => {
          if (stateRef.current.active && !stateRef.current.moved) {
            triggerLongPress();
          }
        }, 500);
      }}
      onPointerMove={(e) => {
        if (!stateRef.current.active || e.pointerId !== stateRef.current.pointerId) return;
        const dist = Math.hypot(
          e.clientX - stateRef.current.startX,
          e.clientY - stateRef.current.startY
        );
        if (dist > 10) {
          clearPress(true);
        }
      }}
      onPointerCancel={() => clearPress(true)}
      onPointerLeave={(e) => {
        if (
          stateRef.current.active &&
          e.pointerId === stateRef.current.pointerId &&
          e.pointerType === 'mouse'
        ) {
          clearPress(true);
        }
      }}
      onPointerUp={(e) => {
        if (e.pointerId !== stateRef.current.pointerId) {
          clearPress(false);
          return;
        }
        const {active, longPressed, moved} = stateRef.current;
        clearPress(false);
        stateRef.current.suppressClickUntil = Date.now() + 800;
        if (longPressed || moved || !active) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        onQuickLog();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        triggerLongPress();
      }}
      onClick={(e) => {
        if (e.detail === 0) {
          stateRef.current.longPressed = false;
          stateRef.current.moved = false;
          onQuickLog();
          return;
        }
        if (
          Date.now() < stateRef.current.suppressClickUntil ||
          stateRef.current.longPressed ||
          stateRef.current.moved
        ) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <span className="preset-amt">{formatCurrency(preset.amount, privacyHidden)}</span>
      <span className="preset-lbl">{preset.label}</span>
      <span className="preset-meta">
        {preset.category} • {preset.paymentMode}
      </span>
    </button>
  );
};
