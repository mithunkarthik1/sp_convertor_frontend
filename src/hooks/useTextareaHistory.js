import { useCallback, useEffect, useRef } from 'react';

const MAX_HISTORY = 100;
const BURST_WINDOW_MS = 450;

/**
 * Manage reliable undo/redo history for a controlled textarea, preserving
 * Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z across typing bursts, Tab, formatted paste,
 * and external updates (Clear / Sample).
 */
export function useTextareaHistory({
  value,
  onChange,
  textareaRef,
  readOnly,
  onAfterApply,
}) {
  const undoStackRef = useRef([]);
  const redoStackRef = useRef([]);
  const lastValueRef = useRef(value);
  const cursorRef = useRef({ start: 0, end: 0 });
  const lastBurstTimeRef = useRef(0);
  const lastEditKindRef = useRef(null);
  const skipNextEffectRef = useRef(false);

  const captureCursor = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    cursorRef.current = {
      start: el.selectionStart ?? 0,
      end: el.selectionEnd ?? 0,
    };
  }, [textareaRef]);

  const pushUndoSnapshot = useCallback((snapshot) => {
    const stack = undoStackRef.current;
    const top = stack[stack.length - 1];
    if (top && top.value === snapshot.value) return;

    stack.push(snapshot);
    if (stack.length > MAX_HISTORY) {
      stack.shift();
    }
    redoStackRef.current = [];
  }, []);

  const applySnapshot = useCallback(
    (snapshot) => {
      if (!onChange) return;
      skipNextEffectRef.current = true;
      lastValueRef.current = snapshot.value;
      lastBurstTimeRef.current = 0;
      lastEditKindRef.current = null;
      onChange(snapshot.value);

      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (!el) return;
        const maxPos = snapshot.value.length;
        const start = Math.min(snapshot.start, maxPos);
        const end = Math.min(snapshot.end, maxPos);
        el.selectionStart = start;
        el.selectionEnd = end;
        cursorRef.current = { start, end };
        onAfterApply?.();
      });
    },
    [onChange, textareaRef, onAfterApply]
  );

  // Track external value changes (e.g. Sample, Clear, Convert auto-format)
  useEffect(() => {
    if (readOnly) {
      lastValueRef.current = value;
      return;
    }

    if (skipNextEffectRef.current) {
      skipNextEffectRef.current = false;
      lastValueRef.current = value;
      return;
    }

    if (value !== lastValueRef.current) {
      pushUndoSnapshot({
        value: lastValueRef.current,
        start: cursorRef.current.start,
        end: cursorRef.current.end,
      });
      lastValueRef.current = value;
      lastBurstTimeRef.current = 0;
      lastEditKindRef.current = null;
    }
  }, [value, readOnly, pushUndoSnapshot]);

  const handleChange = useCallback(
    (nextValue) => {
      if (readOnly || !onChange) return;

      const prevValue = lastValueRef.current;
      const now = Date.now();
      const delta = nextValue.length - prevValue.length;
      const editKind = delta >= 0 ? 'insert' : 'delete';
      const isDiscrete =
        Math.abs(delta) > 1 ||
        now - lastBurstTimeRef.current > BURST_WINDOW_MS ||
        lastEditKindRef.current !== editKind ||
        (delta === 1 && nextValue[cursorRef.current.start] === '\n');

      if (isDiscrete) {
        pushUndoSnapshot({
          value: prevValue,
          start: cursorRef.current.start,
          end: cursorRef.current.end,
        });
      }

      lastBurstTimeRef.current = now;
      lastEditKindRef.current = editKind;
      skipNextEffectRef.current = true;
      lastValueRef.current = nextValue;
      onChange(nextValue);

      captureCursor();
    },
    [readOnly, onChange, pushUndoSnapshot, captureCursor]
  );

  const commitDiscreteEdit = useCallback(
    (nextValue, nextCursorStart, nextCursorEnd = nextCursorStart) => {
      if (readOnly || !onChange) return;

      const el = textareaRef.current;
      const prevStart = el ? el.selectionStart : cursorRef.current.start;
      const prevEnd = el ? el.selectionEnd : cursorRef.current.end;

      pushUndoSnapshot({
        value: lastValueRef.current,
        start: prevStart,
        end: prevEnd,
      });

      lastBurstTimeRef.current = 0;
      lastEditKindRef.current = null;
      skipNextEffectRef.current = true;
      lastValueRef.current = nextValue;
      onChange(nextValue);

      requestAnimationFrame(() => {
        const target = textareaRef.current;
        if (!target) return;
        target.selectionStart = nextCursorStart;
        target.selectionEnd = nextCursorEnd;
        cursorRef.current = { start: nextCursorStart, end: nextCursorEnd };
        onAfterApply?.();
      });
    },
    [readOnly, onChange, textareaRef, pushUndoSnapshot, onAfterApply]
  );

  const undo = useCallback(() => {
    if (readOnly || undoStackRef.current.length === 0) return false;
    const el = textareaRef.current;
    const currentSnapshot = {
      value: lastValueRef.current,
      start: el ? el.selectionStart : cursorRef.current.start,
      end: el ? el.selectionEnd : cursorRef.current.end,
    };
    const previous = undoStackRef.current.pop();
    redoStackRef.current.push(currentSnapshot);
    applySnapshot(previous);
    return true;
  }, [readOnly, textareaRef, applySnapshot]);

  const redo = useCallback(() => {
    if (readOnly || redoStackRef.current.length === 0) return false;
    const el = textareaRef.current;
    const currentSnapshot = {
      value: lastValueRef.current,
      start: el ? el.selectionStart : cursorRef.current.start,
      end: el ? el.selectionEnd : cursorRef.current.end,
    };
    const next = redoStackRef.current.pop();
    undoStackRef.current.push(currentSnapshot);
    applySnapshot(next);
    return true;
  }, [readOnly, textareaRef, applySnapshot]);

  return {
    handleChange,
    commitDiscreteEdit,
    captureCursor,
    undo,
    redo,
  };
}
