import React, { useEffect } from 'react';
import { isValidReportId } from '@/services/reports/report-list';
import { ReportNavigationRequest } from '@/types/report-navigation';

interface EventListenersProps {
  setActiveTab: React.Dispatch<React.SetStateAction<string>>;
  setSelectedInvoiceNo: React.Dispatch<React.SetStateAction<string | null>>;
  setSelectedInvoiceType: React.Dispatch<React.SetStateAction<'Sales' | 'Purchase' | null>>;
  setShowInvoiceDetailsModal: React.Dispatch<React.SetStateAction<boolean>>;
  setTraceProductId: React.Dispatch<React.SetStateAction<number | null>>;
  setShowMovementModal: React.Dispatch<React.SetStateAction<boolean>>;
  fetchTraceData?: (productId: number) => void;
  setPartnerTypeFilter: React.Dispatch<React.SetStateAction<'customer' | 'supplier'>>;
  setSelectedJournalId: React.Dispatch<React.SetStateAction<string | null>>;
  setInvoiceInitialType?: React.Dispatch<React.SetStateAction<'Sales' | 'Purchase'>>;
  setNavigationRequest?: (req: ReportNavigationRequest | null) => void;
  showToast?: (msg: string, type: 'success' | 'error' | 'info') => void;
  locale: string;
}

export default function EventListeners({
  setActiveTab,
  setSelectedInvoiceNo,
  setSelectedInvoiceType,
  setShowInvoiceDetailsModal,
  setTraceProductId,
  setShowMovementModal,
  fetchTraceData,
  setPartnerTypeFilter,
  setSelectedJournalId,
  setInvoiceInitialType,
  setNavigationRequest,
  showToast,
  locale,
}: EventListenersProps) {
  useEffect(() => {
    const handleOpenInvoice = (e: any) => {
      const { invoiceNo, type } = e.detail || {};
      if (invoiceNo && type) {
        setSelectedInvoiceNo(invoiceNo);
        setSelectedInvoiceType(type);
        setShowInvoiceDetailsModal(true);
      }
    };
    const handleOpenProduct = (e: any) => {
      const { productId } = e.detail || {};
      if (productId) {
        setTraceProductId(productId);
        setShowMovementModal(true);
        if (fetchTraceData) fetchTraceData(productId);
        setActiveTab('products');
      }
    };
    const handleOpenCustomer = () => {
      setActiveTab('partners');
      setPartnerTypeFilter('customer');
    };
    const handleOpenSupplier = () => {
      setActiveTab('partners');
      setPartnerTypeFilter('supplier');
    };
    const handleOpenAccount = (e: any) => {
      const { accountCode } = e.detail || {};
      if (accountCode) {
        setSelectedJournalId(accountCode);
        setActiveTab('journals');
      }
    };
    const handleOpenJournal = (e: any) => {
      const { journalId } = e.detail || {};
      if (journalId) {
        setSelectedJournalId(journalId);
        setActiveTab('journals');
      }
    };
    const handleSwitchTab = (e: any) => {
      const { tab, reportType, startDate, endDate, branchId, currencyCode } = e.detail || {};
      if (tab) {
        if (tab === 'sales_invoice') {
          if (setInvoiceInitialType) setInvoiceInitialType('Sales');
          setActiveTab('invoices');
        } else if (tab === 'purchase_invoice') {
          if (setInvoiceInitialType) setInvoiceInitialType('Purchase');
          setActiveTab('invoices');
        } else if (tab === 'reports' && reportType) {
          // Early validation
          if (isValidReportId(reportType)) {
            if (setNavigationRequest) {
              const reqId = typeof window !== 'undefined' && window.crypto && window.crypto.randomUUID
                ? window.crypto.randomUUID()
                : `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
              
              setNavigationRequest({
                requestId: reqId,
                createdAt: new Date().toISOString(),
                reportId: reportType,
                startDate,
                endDate,
                branchId,
                currencyCode
              });
            }
            setActiveTab('reports');
          } else {
            console.error(`[Navigation] Rejected invalid report ID: ${reportType}`);
            if (showToast) {
              showToast(
                locale === 'ar'
                  ? `عذراً، التقرير المطلوب غير معرّف بالنظام (${reportType})`
                  : `Sorry, the requested report is not registered in the system (${reportType})`,
                'error'
              );
            }
          }
        } else {
          setActiveTab(tab);
        }
      }
    };
    // Delegated Hover & Cursor Interactions (Tilt & Magnetic)
    let activeElement: HTMLElement | null = null;
    let activeRect: DOMRect | null = null;

    const handleMouseOver = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const element = (target.closest('.tilt-card') || target.closest('.magnetic-btn') || target.closest('button')) as HTMLElement;
      
      if (element && element !== activeElement) {
        if (element.tagName === 'BUTTON' && (element as HTMLButtonElement).disabled) {
          return;
        }
        activeElement = element;
        activeRect = element.getBoundingClientRect();
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!activeElement || !activeRect) return;

      const x = e.clientX - activeRect.left;
      const y = e.clientY - activeRect.top;
      const xc = activeRect.width / 2;
      const yc = activeRect.height / 2;
      const dx = x - xc;
      const dy = y - yc;

      if (activeElement.classList.contains('tilt-card')) {
        const rx = -(dy / yc) * 1.5;
        const ry = (dx / xc) * 1.5;
        activeElement.style.setProperty('--rx', `${rx}deg`);
        activeElement.style.setProperty('--ry', `${ry}deg`);
      } else {
        const tx = (dx / xc) * 3.5;
        const ty = (dy / yc) * 3.5;
        activeElement.style.setProperty('--tx', `${tx}px`);
        activeElement.style.setProperty('--ty', `${ty}px`);
      }
    };

    const handleMouseOut = (e: MouseEvent) => {
      const related = e.relatedTarget as HTMLElement;
      if (!related || (activeElement && !activeElement.contains(related))) {
        if (activeElement) {
          activeElement.style.setProperty('--rx', '0deg');
          activeElement.style.setProperty('--ry', '0deg');
          activeElement.style.setProperty('--tx', '0px');
          activeElement.style.setProperty('--ty', '0px');
        }
        activeElement = null;
        activeRect = null;
      }
    };

    window.addEventListener('open-invoice', handleOpenInvoice);
    window.addEventListener('open-product', handleOpenProduct);
    window.addEventListener('open-customer', handleOpenCustomer);
    window.addEventListener('open-supplier', handleOpenSupplier);
    window.addEventListener('open-account', handleOpenAccount);
    window.addEventListener('open-journal', handleOpenJournal);
    window.addEventListener('switch-tab', handleSwitchTab);

    document.addEventListener('mouseover', handleMouseOver);
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseout', handleMouseOut);

    return () => {
      window.removeEventListener('open-invoice', handleOpenInvoice);
      window.removeEventListener('open-product', handleOpenProduct);
      window.removeEventListener('open-customer', handleOpenCustomer);
      window.removeEventListener('open-supplier', handleOpenSupplier);
      window.removeEventListener('open-account', handleOpenAccount);
      window.removeEventListener('open-journal', handleOpenJournal);
      window.removeEventListener('switch-tab', handleSwitchTab);

      document.removeEventListener('mouseover', handleMouseOver);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseout', handleMouseOut);
    };
  }, [setActiveTab, setSelectedInvoiceNo, setSelectedInvoiceType, setShowInvoiceDetailsModal, setTraceProductId, setShowMovementModal, fetchTraceData, setPartnerTypeFilter, setSelectedJournalId, setInvoiceInitialType]);
  return null;
}
