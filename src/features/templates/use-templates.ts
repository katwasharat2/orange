"use client";

import { useEffect, useState } from "react";

import { fetchTemplates } from "@/features/templates/template.api";
import type { SavedTemplate } from "@/features/templates/template.schema";

export function useTemplates() {
  const [templates, setTemplates] = useState<SavedTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [request, setRequest] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const items = await fetchTemplates(controller.signal);
        if (!controller.signal.aborted) setTemplates(items);
      } catch (error) {
        if (!controller.signal.aborted)
          setError(
            error instanceof Error
              ? error.message
              : "Templates could not be loaded.",
          );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [request]);

  function refresh() {
    setError("");
    setLoading(true);
    setRequest((value) => value + 1);
  }

  function remember(template: SavedTemplate) {
    setTemplates((items) =>
      [...items.filter(({ id }) => id !== template.id), template].sort(
        (left, right) => left.name.localeCompare(right.name),
      ),
    );
  }

  function forget(id: string) {
    setTemplates((items) => items.filter((template) => template.id !== id));
  }

  return { templates, loading, error, refresh, remember, forget };
}
