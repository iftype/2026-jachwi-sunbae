import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import usePerformanceMark from '@/shared/lib/hooks/usePerformanceMark';

describe('usePerformanceMark', () => {
  afterEach(() => performance.clearMarks());

  it('표시가 남으면 true로 바뀐다', async () => {
    const { result } = renderHook(() => usePerformanceMark('test:ready'));
    expect(result.current).toBe(false);
    performance.mark('test:ready');
    await waitFor(() => expect(result.current).toBe(true));
  });

  it('끄면 표시가 있어도 false다', () => {
    performance.mark('test:off');
    const { result } = renderHook(() => usePerformanceMark('test:off', false));
    expect(result.current).toBe(false);
  });
});
