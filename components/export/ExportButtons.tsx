"use client";

import { useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ExportButtons({
  onCsv,
  onExcel,
}: {
  onCsv: () => void;
  onExcel?: () => Promise<void>;
}) {
  const [exportingExcel, setExportingExcel] = useState(false);

  return (
    <div className="flex gap-2">
      <Button type="button" variant="outline" size="sm" onClick={onCsv}>
        <Download className="mr-1.5 h-3.5 w-3.5" /> Export CSV
      </Button>
      {onExcel && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={exportingExcel}
          onClick={async () => {
            setExportingExcel(true);
            try {
              await onExcel();
            } finally {
              setExportingExcel(false);
            }
          }}
        >
          <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
          {exportingExcel ? "Exporting…" : "Export Excel"}
        </Button>
      )}
    </div>
  );
}
