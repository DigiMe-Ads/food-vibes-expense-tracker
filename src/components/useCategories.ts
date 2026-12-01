import { useCallback, useEffect, useState } from "react";
import { api, type Category } from "../api";

/** The admin-managed category list, loaded once after sign-in and reloaded when the admin edits it. */
export function useCategories(enabled: boolean) {
  const [categories, setCategories] = useState<Category[]>([]);

  const reload = useCallback(() => {
    api.listCategories().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    if (enabled) reload();
  }, [enabled, reload]);

  return { categories, reload };
}
