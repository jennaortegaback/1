import React, {useEffect, useRef, useState} from 'react';
import {CustomCategory, ExpenseEntry} from '../types';
import {hapticDelete, hapticTap} from '../utils/haptics';
import {formatCurrency, getCategoryMeta} from '../utils/storage';
import {CategoryIcon} from './CategoryIcon';

interface SwipeableTxCardProps {
  item: ExpenseEntry;
  customCategories: CustomCategory[];
  privacyHidden: boolean;
  onEdit: (id: string) => void;
  onTrash: (id: string) => void;
}

const SWIPE_THRESHOLD = 72;
const FLICK_MIN_DISTANCE = 48;
const FLICK_MAX_MS = 220;
const MAX_SWIPE_OFFSET = 128;

export const SwipeableTxCard: React.FC<SwipeableTxCardProps> = ({
  item,
  customCategories,
  privacyHidden,
  onEdit,
  onTrash,
}) => {
  const [translateX, setTranslateX] = useState(0);
  const [swiping, setSwiping] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const callbacksRef = useRef({onEdit, onTrash, itemId: item.id});
  callbacksRef.current = {onEdit, onTrash, itemId: item.id};

  const touchRef = useRef({
    startX: 0,
    startY: 0,
    startTime: 0,
    dx: 0,
    active: false,
    directionLock: null as null | 'horizontal' | 'vertical',
    hasMoved: false,
    crossedThreshold: null as null | 'edit' | 'delete',
    blockClickUntil: 0,
    isDeleting: false,
  });

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const handleTouchStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.touches.length !== 1 || touchRef.current.isDeleting) {
        touchRef.current.active = false;
        return;
      }
      if (target && target.closest('.tx-action-icon')) {
        touchRef.current.active = false;
        return;
      }
      touchRef.current.active = true;
      touchRef.current.startX = e.touches[0].clientX;
      touchRef.current.startY = e.touches[0].clientY;
      touchRef.current.startTime = Date.now();
      touchRef.current.dx = 0;
      touchRef.current.directionLock = null;
      touchRef.current.hasMoved = false;
      touchRef.current.crossedThreshold = null;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!touchRef.current.active || e.touches.length !== 1) return;
      const diffX = e.touches[0].clientX - touchRef.current.startX;
      const diffY = e.touches[0].clientY - touchRef.current.startY;

      if (Math.abs(diffX) > 6 || Math.abs(diffY) > 6) {
        touchRef.current.hasMoved = true;
      }

      if (!touchRef.current.directionLock) {
        if (Math.abs(diffY) > 10 && Math.abs(diffY) >= Math.abs(diffX)) {
          touchRef.current.directionLock = 'vertical';
          return;
        }
        if (Math.abs(diffX) > 10 && Math.abs(diffX) > Math.abs(diffY) * 1.15) {
          touchRef.current.directionLock = 'horizontal';
          setSwiping(true);
        }
      }

      if (touchRef.current.directionLock === 'horizontal') {
        if (e.cancelable) {
          e.preventDefault();
        }
        const clamped = Math.max(-MAX_SWIPE_OFFSET, Math.min(MAX_SWIPE_OFFSET, diffX));
        touchRef.current.dx = clamped;
        setTranslateX(clamped);

        const nextThreshold: null | 'edit' | 'delete' =
          clamped >= SWIPE_THRESHOLD
            ? 'edit'
            : clamped <= -SWIPE_THRESHOLD
              ? 'delete'
              : null;
        if (nextThreshold && nextThreshold !== touchRef.current.crossedThreshold) {
          hapticTap();
        }
        touchRef.current.crossedThreshold = nextThreshold;
      }
    };

    const handleTouchEnd = () => {
      if (!touchRef.current.active) return;
      touchRef.current.active = false;
      const {directionLock, dx, hasMoved, startTime} = touchRef.current;
      const elapsed = Date.now() - startTime;
      const isQuickFlick = elapsed <= FLICK_MAX_MS;

      if (directionLock === 'horizontal') {
        touchRef.current.blockClickUntil = Date.now() + 600;
        setSwiping(false);

        const shouldDelete = dx <= -SWIPE_THRESHOLD || (isQuickFlick && dx <= -FLICK_MIN_DISTANCE);
        const shouldEdit = dx >= SWIPE_THRESHOLD || (isQuickFlick && dx >= FLICK_MIN_DISTANCE);

        if (shouldDelete) {
          touchRef.current.isDeleting = true;
          setTranslateX(-380);
          hapticDelete();
          const idToTrash = callbacksRef.current.itemId;
          window.setTimeout(() => {
            callbacksRef.current.onTrash(idToTrash);
          }, 150);
        } else if (shouldEdit) {
          setTranslateX(0);
          hapticTap();
          callbacksRef.current.onEdit(callbacksRef.current.itemId);
        } else {
          setTranslateX(0);
        }
      } else if (hasMoved) {
        touchRef.current.blockClickUntil = Date.now() + 400;
      }

      touchRef.current.directionLock = null;
      touchRef.current.dx = 0;
      touchRef.current.hasMoved = false;
      touchRef.current.crossedThreshold = null;
    };

    const handleTouchCancel = () => {
      touchRef.current.active = false;
      touchRef.current.directionLock = null;
      touchRef.current.dx = 0;
      touchRef.current.hasMoved = false;
      touchRef.current.crossedThreshold = null;
      touchRef.current.blockClickUntil = Date.now() + 400;
      setSwiping(false);
      if (!touchRef.current.isDeleting) setTranslateX(0);
    };

    el.addEventListener('touchstart', handleTouchStart, {passive: true});
    el.addEventListener('touchmove', handleTouchMove, {passive: false});
    el.addEventListener('touchend', handleTouchEnd, {passive: true});
    el.addEventListener('touchcancel', handleTouchCancel, {passive: true});

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, []);

  const isEarn = item.type === 'earning';
  const meta = getCategoryMeta(item.category, customCategories, item.type);
  const swipeDir: 'edit' | 'delete' | null =
    translateX > 4 ? 'edit' : translateX < -4 ? 'delete' : null;
  const editReady = translateX >= SWIPE_THRESHOLD;
  const deleteReady = translateX <= -SWIPE_THRESHOLD;

  return (
    <div className="swipe-shell">
      <div className={`swipe-bg ${swipeDir ? 'visible' : ''}`} aria-hidden="true">
        {swipeDir === 'edit' && (
          <div className={`swipe-bg-edit ${editReady ? 'ready' : ''}`}>
            <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z"
              />
            </svg>
            <span>{editReady ? 'Release to Edit' : 'Edit'}</span>
          </div>
        )}
        {swipeDir === 'delete' && (
          <div className={`swipe-bg-del ${deleteReady ? 'ready' : ''}`}>
            <span>{deleteReady ? 'Release to Delete' : 'Delete'}</span>
            <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
              />
            </svg>
          </div>
        )}
      </div>
      <div
        ref={cardRef}
        className={`tx-item swipe-card ${swiping ? 'swiping' : ''}`}
        style={{
          borderLeftColor: meta.bar,
          transform: `translate3d(${translateX}px, 0, 0)`,
        }}
        onClick={(e) => {
          const target = e.target as HTMLElement | null;
          if (target && target.closest('.tx-action-icon')) return;
          if (
            touchRef.current.isDeleting ||
            swiping ||
            Date.now() < touchRef.current.blockClickUntil
          ) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          onEdit(item.id);
        }}
      >
        <div className="tx-left">
          <div className={`cat-icon-wrap ${meta.tint} shrink-0`}>
            <CategoryIcon id={item.category} />
          </div>
          <div className="min-w-0">
            <div className="tx-title-row">
              <span className="tx-title">{meta.label}</span>
              <span className="tx-mode-tag">{item.paymentMode || 'UPI'}</span>
            </div>
            <div className="tx-sub">
              {item.note ? `${item.note} • ` : ''}
              {item.time || ''}
            </div>
          </div>
        </div>
        <div className="tx-right">
          <span className={`tx-amt-badge ${isEarn ? 'earn' : 'exp'} tabular-nums`}>
            {isEarn ? '+' : '-'}
            {formatCurrency(item.amount, privacyHidden)}
          </span>
          <button
            type="button"
            className="tx-action-icon del"
            aria-label="Move to Trash"
            onClick={(e) => {
              e.stopPropagation();
              onTrash(item.id);
            }}
          >
            <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.1" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};
