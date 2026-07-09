'use client';

import React from 'react';

// --- Card Skeleton for KPIs and dashboard metrics ---
export function CardSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-5 animate-pulse">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-base)] flex flex-col justify-between h-32">
          <div className="flex justify-between items-start">
            <div className="h-4 bg-[var(--bg-hover)] rounded w-2/3"></div>
            <div className="h-8 w-8 rounded-full bg-[var(--bg-hover)]"></div>
          </div>
          <div className="mt-4 space-y-2">
            <div className="h-6 bg-[var(--bg-hover)] rounded w-1/2"></div>
            <div className="h-3 bg-[var(--bg-hover)] rounded w-1/3"></div>
          </div>
        </div>
      ))}
    </div>
  );
}

// --- Table Rows Skeleton to render inside standard tables ---
export function TableSkeleton({ cols = 6, rows = 5 }: { cols?: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rIdx) => (
        <tr key={rIdx} className="animate-pulse border-b border-[#21262d]">
          {Array.from({ length: cols }).map((_, cIdx) => (
            <td key={cIdx} className="p-3">
              <div className="h-4 bg-[var(--bg-hover)] rounded w-full"></div>
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

// --- Report Center Sheet Skeleton ---
export function ReportSkeleton() {
  return (
    <div className="space-y-6 animate-pulse p-6 bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl text-start">
      <div className="flex justify-between items-center border-b border-[var(--border-base)] pb-4">
        <div className="space-y-2 w-1/3">
          <div className="h-6 bg-[var(--bg-hover)] rounded"></div>
          <div className="h-3 bg-[var(--bg-hover)] rounded w-2/3"></div>
        </div>
        <div className="h-8 bg-[var(--bg-hover)] rounded w-24"></div>
      </div>
      
      {/* Report metadata block */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4 bg-[var(--bg-base)] rounded-lg">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <div className="h-3 bg-[var(--bg-hover)] rounded w-1/2"></div>
            <div className="h-5 bg-[var(--bg-hover)] rounded w-3/4"></div>
          </div>
        ))}
      </div>

      {/* Table rows */}
      <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
        <div className="h-8 bg-[var(--bg-surface)] border-b border-[var(--border-base)]"></div>
        <div className="p-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              <div className="h-4 bg-[var(--bg-hover)] rounded flex-1"></div>
              <div className="h-4 bg-[var(--bg-hover)] rounded w-24"></div>
              <div className="h-4 bg-[var(--bg-hover)] rounded w-24"></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// --- Invoice Entry Form Skeleton ---
export function InvoiceSkeleton() {
  return (
    <div className="space-y-6 animate-pulse p-6 bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl text-start">
      <div className="flex justify-between items-center border-b border-[var(--border-base)] pb-4">
        <div className="h-6 bg-[var(--bg-hover)] rounded w-1/4"></div>
        <div className="h-8 bg-[var(--bg-hover)] rounded w-32"></div>
      </div>

      {/* Meta grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-[var(--bg-base)] p-4 rounded-xl border border-[var(--border-base)]">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <div className="h-3 bg-[var(--bg-hover)] rounded w-1/2"></div>
            <div className="h-8 bg-[var(--bg-hover)] rounded w-full"></div>
          </div>
        ))}
      </div>

      {/* Lines Table */}
      <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)] space-y-4 p-4">
        <div className="flex gap-4">
          <div className="h-4 bg-[var(--bg-hover)] rounded flex-1"></div>
          <div className="h-4 bg-[var(--bg-hover)] rounded w-16"></div>
          <div className="h-4 bg-[var(--bg-hover)] rounded w-16"></div>
          <div className="h-4 bg-[var(--bg-hover)] rounded w-24"></div>
          <div className="h-4 bg-[var(--bg-hover)] rounded w-28"></div>
        </div>
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex gap-4 items-center">
            <div className="h-8 bg-[var(--bg-surface)] rounded flex-1"></div>
            <div className="h-8 bg-[var(--bg-surface)] rounded w-16"></div>
            <div className="h-8 bg-[var(--bg-surface)] rounded w-16"></div>
            <div className="h-8 bg-[var(--bg-surface)] rounded w-24"></div>
            <div className="h-8 bg-[var(--bg-surface)] rounded w-28"></div>
          </div>
        ))}
      </div>
      
      {/* Footer totals */}
      <div className="flex justify-between items-end">
        <div className="w-1/3 h-12 bg-[var(--bg-hover)] rounded"></div>
        <div className="w-1/3 space-y-2">
          <div className="h-4 bg-[var(--bg-hover)] rounded"></div>
          <div className="h-4 bg-[var(--bg-hover)] rounded w-5/6"></div>
          <div className="h-6 bg-[var(--bg-hover)] rounded"></div>
        </div>
      </div>
    </div>
  );
}

// --- Directory / List page Skeleton (For Products & Partners page) ---
export function DirectorySkeleton() {
  return (
    <div className="space-y-6 animate-pulse p-6 bg-[var(--bg-surface)] border border-[var(--border-base)] rounded-xl text-start">
      <div className="flex justify-between items-center border-b border-[var(--border-base)] pb-4">
        <div className="space-y-2 w-1/3">
          <div className="h-6 bg-[var(--bg-hover)] rounded"></div>
          <div className="h-3 bg-[var(--bg-hover)] rounded w-2/3"></div>
        </div>
        <div className="h-8 bg-[var(--bg-hover)] rounded w-36"></div>
      </div>

      {/* Search and filter bar */}
      <div className="h-10 bg-[var(--bg-base)] rounded-lg border border-[var(--border-base)] w-full"></div>

      {/* Table grid */}
      <div className="border border-[var(--border-base)] rounded-lg overflow-hidden bg-[var(--bg-base)]">
        <div className="h-8 bg-[var(--bg-surface)] border-b border-[var(--border-base)]"></div>
        <div className="p-4 space-y-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              <div className="h-4 bg-[var(--bg-hover)] rounded w-24"></div>
              <div className="h-4 bg-[var(--bg-hover)] rounded flex-1"></div>
              <div className="h-4 bg-[var(--bg-hover)] rounded w-32"></div>
              <div className="h-4 bg-[var(--bg-hover)] rounded w-20"></div>
              <div className="h-4 bg-[var(--bg-hover)] rounded w-24"></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
