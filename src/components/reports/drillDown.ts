interface DrillDownData {
  title: string;
  data: any[];
  columns: { key: string; label: string; type?: 'currency' | 'date' | 'status' }[];
}

export type { DrillDownData };
