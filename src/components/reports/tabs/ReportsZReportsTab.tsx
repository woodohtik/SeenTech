import { FileText, Calculator } from 'lucide-react';
import { DatePicker } from '../../ui/DatePicker';
import ZReport from '../../ZReport';
import { ReadingCard } from '../../readings/ReadingCard';
import { ReadingEmpty } from '../../readings/ReadingEmpty';
import type { TFunction } from 'i18next';

/** seen-split-large-files-task.md, wave C: moved as it was from src/components/Reports.tsx. */
interface ReportsZReportsTabProps {
  t: TFunction<"translation", undefined>;
  selectedZDate: string;
  setSelectedZDate: React.Dispatch<React.SetStateAction<string>>;
  fetchDailyZReport: (date: string) => Promise<void>;
  loadingZ: boolean;
  dailyZData: any;
  setDailyZData: React.Dispatch<any>;
}

export default function ReportsZReportsTab({ t, selectedZDate, setSelectedZDate, fetchDailyZReport, loadingZ, dailyZData, setDailyZData }: ReportsZReportsTabProps) {
  return (
    <div className="space-y-4 main-640:space-y-8">
      <ReadingCard className="mx-auto max-w-xl" title={t('reports.eod_title')} hint={t('reports.eod_desc')} icon={<Calculator aria-hidden="true" />}>
        <div className="flex flex-col gap-4 max-w-sm mx-auto">
          <div className="space-y-1.5 main-640:space-y-2 text-right">
            <label className="text-sm font-black text-content-muted uppercase mr-2">{t('reports.select_date')}</label>
            <DatePicker 
              id="report-date-input" 
              value={selectedZDate} 
              onChange={(val) => setSelectedZDate(val)} 
            />
          </div>
          <button 
            onClick={() => fetchDailyZReport(selectedZDate)}
            disabled={loadingZ || !selectedZDate}
            className="w-full bg-brand text-white py-3 rounded-xl font-black text-sm main-640:text-base hover:bg-brand/90 transition-all disabled:opacity-50 flex items-center justify-center gap-3"
          >
            {loadingZ ? (
              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
            ) : (
              <>
                <FileText size={18} className="main-640:w-5 main-640:h-5" />
                <span>{t('reports.generate_consolidated')}</span>
              </>
            )}
          </button>
        </div>
      </ReadingCard>
    
      {dailyZData && (
        <div className="bg-white rounded-3xl border border-border shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4">
          <ZReport 
            data={dailyZData} 
            onClose={() => setDailyZData(null)} 
          />
        </div>
      )}
    
      {!dailyZData && !loadingZ && (
        <div className="mx-auto max-w-xl"><ReadingEmpty>{t('reports.no_report_generated')}</ReadingEmpty></div>
      )}
    </div>
  );
}
