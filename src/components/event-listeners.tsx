import React, { useEffect } from 'react';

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
}: EventListenersProps) {
  useEffect(() => {
    const handleOpenInvoice = (e: any) => {
      const { invoiceNo, type } = e.detail || {};
      if (invoiceNo && type) {
        setSelectedInvoiceNo(invoiceNo);
        setSelectedInvoiceType(type);
        setShowInvoiceDetailsModal(true);
        setActiveTab('invoices');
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
      const { tab } = e.detail || {};
      if (tab) {
        if (tab === 'sales_invoice') {
          if (setInvoiceInitialType) setInvoiceInitialType('Sales');
          setActiveTab('invoices');
        } else if (tab === 'purchase_invoice') {
          if (setInvoiceInitialType) setInvoiceInitialType('Purchase');
          setActiveTab('invoices');
        } else {
          setActiveTab(tab);
        }
      }
    };
    window.addEventListener('open-invoice', handleOpenInvoice);
    window.addEventListener('open-product', handleOpenProduct);
    window.addEventListener('open-customer', handleOpenCustomer);
    window.addEventListener('open-supplier', handleOpenSupplier);
    window.addEventListener('open-account', handleOpenAccount);
    window.addEventListener('open-journal', handleOpenJournal);
    window.addEventListener('switch-tab', handleSwitchTab);
    return () => {
      window.removeEventListener('open-invoice', handleOpenInvoice);
      window.removeEventListener('open-product', handleOpenProduct);
      window.removeEventListener('open-customer', handleOpenCustomer);
      window.removeEventListener('open-supplier', handleOpenSupplier);
      window.removeEventListener('open-account', handleOpenAccount);
      window.removeEventListener('open-journal', handleOpenJournal);
      window.removeEventListener('switch-tab', handleSwitchTab);
    };
  }, [setActiveTab, setSelectedInvoiceNo, setSelectedInvoiceType, setShowInvoiceDetailsModal, setTraceProductId, setShowMovementModal, fetchTraceData, setPartnerTypeFilter, setSelectedJournalId, setInvoiceInitialType]);
  return null;
}
