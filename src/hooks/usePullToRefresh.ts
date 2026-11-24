import { useCallback, useState } from "react";

const TINT = "#3A2018";

/** Shared pull-to-refresh state for tab screens. */
export function usePullToRefresh(onRefresh: () => Promise<void>) {
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }, [onRefresh, refreshing]);

  return {
    refreshing,
    onRefresh: refresh,
    refreshControlProps: {
      refreshing,
      onRefresh: () => {
        void refresh();
      },
      tintColor: TINT,
      colors: [TINT] as string[],
      progressBackgroundColor: "#FFFCF7",
    },
  };
}
