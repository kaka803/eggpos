"use client";

import React, { useState, useRef } from "react";
import { useApp } from "@/context/AppContext";
import { Share2, Download, Loader2, X, MessageCircle } from "lucide-react";
import { generateWhatsAppInvoiceMessage, getWhatsAppPhoneUrl } from "@/lib/whatsappTemplate";

export default function ReceiptModal() {
  const { activeReceipt, showReceiptModal, closeReceipt, EGGS_PER_PETI, settings } = useApp();
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [isSharingPdf, setIsSharingPdf] = useState(false);
  const receiptRef = useRef(null);

  if (!showReceiptModal || !activeReceipt) return null;

  const godamName = settings?.godamName || activeReceipt.godamName || "AL-BARKAT EGG WHOLESALE";
  const godamAddress = settings?.godamAddress || activeReceipt.godamAddress || "";
  const godamCity = settings?.godamCity || activeReceipt.godamCity || "";
  const godamPhone = settings?.godamPhone || activeReceipt.godamPhone || "";
  const addressLine = [godamAddress, godamCity].filter(Boolean).join(", ");

  // Share PDF directly to WhatsApp using Web Share API
  const handleWhatsAppShare = async () => {
    if (!activeReceipt) return;
    setIsSharingPdf(true);
    try {
      const { getThermalReceiptPDFBlob } = await import("@/lib/thermalPdf");
      const pdfBlob = getThermalReceiptPDFBlob(activeReceipt, EGGS_PER_PETI, settings);
      if (!pdfBlob) throw new Error("PDF generation failed");

      const fileName = `invoice_${activeReceipt.id || "receipt"}.pdf`;
      const pdfFile = new File([pdfBlob], fileName, { type: "application/pdf" });

      if (navigator.canShare && navigator.canShare({ files: [pdfFile] })) {
        // Web Share API with PDF file — opens native share sheet (WhatsApp, etc.)
        await navigator.share({
          title: `Invoice #${activeReceipt.id} — ${activeReceipt.shopName}`,
          text: `${godamName} — Invoice #${activeReceipt.id}`,
          files: [pdfFile],
        });
      } else {
        // Fallback: download PDF (desktop browsers that don't support file sharing)
        const url = URL.createObjectURL(pdfBlob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
        alert("PDF downloaded — open WhatsApp and attach the file manually.");
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        console.error("WhatsApp PDF share failed:", err);
        alert("Sharing failed. PDF will be downloaded instead.");
      }
    } finally {
      setIsSharingPdf(false);
    }
  };

  // Direct WhatsApp chat to specific customer number with PDF download link
  const handleDirectWhatsApp = () => {
    if (!activeReceipt) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const message = generateWhatsAppInvoiceMessage(activeReceipt, origin, settings);
    const url = getWhatsAppPhoneUrl(activeReceipt.phone, message);
    window.open(url, "_blank");
  };

  const grossEggs = activeReceipt.grossEggs || activeReceipt.petis * EGGS_PER_PETI + (activeReceipt.looseEggs || 0);
  const brokenEggs = Number(activeReceipt.brokenEggs) || 0;
  const netEggs = activeReceipt.netEggs || grossEggs - brokenEggs;

  // Generate and download direct 80mm Thermal PDF roll
  const handleDownloadPDF = async () => {
    if (!activeReceipt) return;

    try {
      setIsGeneratingPdf(true);
      const { downloadThermalReceiptPDF } = await import("@/lib/thermalPdf");
      downloadThermalReceiptPDF(activeReceipt, EGGS_PER_PETI, settings);
    } catch (err) {
      console.error("PDF generation failed:", err);
      alert("Failed to generate thermal PDF. Please try again.");
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-[360px] my-auto flex flex-col">
        {/* Top Control Bar */}
        <div className="flex items-center justify-between bg-slate-900 text-white px-4 py-2.5 rounded-t-2xl">
          <span className="text-xs font-mono font-bold tracking-wider text-amber-400">
            THERMAL RECEIPT (80mm)
          </span>
          <button
            onClick={closeReceipt}
            className="w-7 h-7 rounded-full bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center text-xs"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Authentic POS Thermal Paper Slip */}
        <div
          ref={receiptRef}
          id="printable-receipt"
          className="bg-white text-neutral-900 p-5 sm:p-6 font-mono text-[11px] leading-relaxed shadow-xl border border-neutral-300 select-text"
          style={{
            fontFamily: "'Courier New', Courier, monospace",
          }}
        >
          {/* Top Header: Godam Name & Contact */}
          <div className="text-center pb-2.5 border-b-2 border-dashed border-neutral-800 space-y-0.5">
            <h1 className="font-black text-sm tracking-wide uppercase text-black">
              {godamName}
            </h1>
            {addressLine && (
              <p className="uppercase text-[10px] font-semibold text-neutral-700">
                {addressLine}
              </p>
            )}
            {godamPhone && (
              <p className="text-[10px] font-bold text-neutral-800">
                TEL: {godamPhone}
              </p>
            )}
          </div>

          {/* Invoice & Salesman Meta */}
          <div className="py-2 border-b border-dashed border-neutral-400 space-y-0.5 text-[10.5px]">
            <div className="flex justify-between">
              <span className="text-neutral-600">INVOICE:</span>
              <span className="font-black text-black">#{activeReceipt.id || activeReceipt.invoiceNo || "-"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600">DATE:</span>
              <span className="font-bold text-neutral-900">{activeReceipt.date} {activeReceipt.time || ""}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600">SALESMAN:</span>
              <span className="font-bold text-neutral-900">{activeReceipt.salesmanName || "Salesman"}</span>
            </div>
          </div>

          {/* Customer / Shop Info */}
          <div className="py-2 border-b-2 border-neutral-900 space-y-0.5 text-[10.5px]">
            <div className="flex">
              <span className="w-20 text-neutral-600 shrink-0">SHOP</span>
              <span className="font-black uppercase text-black">: {activeReceipt.shopName || "CASH CUSTOMER"}</span>
            </div>
            <div className="flex">
              <span className="w-20 text-neutral-600 shrink-0">CUSTOMER</span>
              <span className="font-bold text-neutral-900">: {activeReceipt.shopkeeperName || "-"}</span>
            </div>
            <div className="flex">
              <span className="w-20 text-neutral-600 shrink-0">PHONE</span>
              <span className="font-bold text-neutral-900">: {activeReceipt.phone || "-"}</span>
            </div>
            {activeReceipt.area && (
              <div className="flex">
                <span className="w-20 text-neutral-600 shrink-0">AREA</span>
                <span className="text-neutral-800">: {activeReceipt.area}</span>
              </div>
            )}
          </div>

          {/* Table Header */}
          <div className="flex justify-between font-black text-[10px] py-1.5 border-b border-neutral-800 text-black uppercase">
            <span className="flex-1 text-left">ITEM</span>
            <span className="w-10 text-right">QTY</span>
            <span className="w-14 text-right">RATE</span>
            <span className="w-16 text-right">TOTAL</span>
          </div>

          {/* Items Rows */}
          <div className="space-y-1.5 py-2 text-[10.5px] border-b border-dashed border-neutral-400">
            {Array.isArray(activeReceipt.items) && activeReceipt.items.length > 0 ? (
              activeReceipt.items.map((it, idx) => {
                const itPetis = Number(it.petis) || 0;
                const itLoose = Number(it.looseEggs) || 0;
                const itRate = Number(it.ratePerPeti) || 0;
                const itGovt = Number(it.govtRatePerPeti) || 0;
                const itTotal = Number(it.amount) || 0;
                const qtyParts = [];
                if (itPetis > 0) qtyParts.push(`${itPetis}P`);
                if (it.trays > 0) qtyParts.push(`${it.trays}T`);
                if (it.khulayAnday > 0) qtyParts.push(`${it.khulayAnday}E`);
                if (qtyParts.length === 0 && itLoose > 0) qtyParts.push(`${itLoose}E`);

                return (
                  <div key={idx}>
                    <div className="flex justify-between font-bold text-black">
                      <span className="flex-1 text-left truncate pr-1">
                        EGGS ITEM {activeReceipt.items.length > 1 ? `#${idx + 1}` : ""} ({Number(it.grossEggs || itPetis * EGGS_PER_PETI + itLoose).toLocaleString()}E)
                      </span>
                      <span className="w-12 text-right">{qtyParts.join("+") || "0"}</span>
                      <span className="w-14 text-right">{itRate.toLocaleString()}</span>
                      <span className="w-16 text-right font-black">{itTotal.toLocaleString()}</span>
                    </div>
                    {itGovt > itRate && (
                      <div className="text-[9px] text-neutral-600">
                        Govt Rate: {itGovt.toLocaleString()} | Disc: -{itGovt - itRate}/peti
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <>
                {/* Legacy Single-Item Display: Petis */}
                {Number(activeReceipt.petis) > 0 && (
                  <div>
                    <div className="flex justify-between font-bold text-black">
                      <span className="flex-1 text-left truncate pr-1">PETIS ({activeReceipt.petis * EGGS_PER_PETI} EGGS)</span>
                      <span className="w-10 text-right">{activeReceipt.petis}</span>
                      <span className="w-14 text-right">{Number(activeReceipt.ratePerPeti).toLocaleString()}</span>
                      <span className="w-16 text-right font-black">{(activeReceipt.petis * activeReceipt.ratePerPeti).toLocaleString()}</span>
                    </div>
                    {activeReceipt.govtRatePerPeti && Number(activeReceipt.govtRatePerPeti) > Number(activeReceipt.ratePerPeti) && (
                      <div className="text-[9px] text-neutral-600">
                        Govt Rate: {Number(activeReceipt.govtRatePerPeti).toLocaleString()} | Disc: -{Number(activeReceipt.govtRatePerPeti) - Number(activeReceipt.ratePerPeti)}/peti
                      </div>
                    )}
                  </div>
                )}

                {/* Loose Eggs */}
                {activeReceipt.looseEggs > 0 && (
                  <div className="flex justify-between font-bold text-black">
                    <span className="flex-1 text-left truncate pr-1">LOOSE / TRAYS</span>
                    <span className="w-10 text-right">{activeReceipt.looseEggs}</span>
                    <span className="w-14 text-right">{activeReceipt.ratePerEgg}</span>
                    <span className="w-16 text-right font-black">
                      {Math.round(
                        activeReceipt.looseEggs * (activeReceipt.ratePerPeti / EGGS_PER_PETI)
                      ).toLocaleString()}
                    </span>
                  </div>
                )}
              </>
            )}

            {/* Broken Eggs Deduction */}
            {brokenEggs > 0 && (
              <div className="flex justify-between font-bold text-red-700">
                <span className="flex-1 text-left truncate pr-1">BROKEN (DAMAGE)</span>
                <span className="w-10 text-right">-{brokenEggs}</span>
                <span className="w-14 text-right">-</span>
                <span className="w-16 text-right font-black">-{Number(activeReceipt.brokenDeduction || 0).toLocaleString()}</span>
              </div>
            )}
          </div>

          {/* Egg Count Summary */}
          <div className="flex justify-between text-[10px] py-1.5 border-b border-dashed border-neutral-400">
            <span className="text-neutral-700">
              Gross: <strong>{grossEggs.toLocaleString()}</strong>
              {brokenEggs > 0 && <span className="text-red-700 font-bold"> | Broken: -{brokenEggs}</span>}
            </span>
            <span className="font-black text-black">Net: {netEggs.toLocaleString()} Eggs</span>
          </div>

          {/* Sub Totals */}
          <div className="space-y-1 py-2 text-[11px] border-b-2 border-neutral-900">
            <div className="flex justify-between">
              <span className="text-neutral-700 font-semibold">Today&apos;s Bill:</span>
              <span className="font-bold text-black">
                Rs. {Number(
                  activeReceipt.currentSaleAmount ||
                  (Number(activeReceipt.totalAmount) - (Number(activeReceipt.previousBalance) || 0))
                ).toLocaleString()}
              </span>
            </div>

            {Number(activeReceipt.previousBalance) > 0 && (
              <div className="flex justify-between text-red-700 font-bold">
                <span>Previous Udhaar:</span>
                <span>+ Rs. {Number(activeReceipt.previousBalance).toLocaleString()}</span>
              </div>
            )}
          </div>

          {/* Bill Total, Cash Wasool, Balance */}
          <div className="space-y-1 py-2 text-[11px] border-b-2 border-neutral-900">
            <div className="flex justify-between font-black text-[13px] text-black">
              <span>BILL TOTAL:</span>
              <span>
                Rs. {Number(
                  activeReceipt.grandTotal || activeReceipt.totalAmount
                ).toLocaleString()}
              </span>
            </div>

            <div className="flex justify-between font-bold text-neutral-900">
              <span>Cash Wasool:</span>
              <span>Rs. {Number(activeReceipt.paidAmount).toLocaleString()}</span>
            </div>

            <div
              className={`flex justify-between font-black text-[13px] pt-0.5 ${
                Number(activeReceipt.remainingBalance) > 0 ? "text-red-700" : "text-emerald-800"
              }`}
            >
              <span>{Number(activeReceipt.remainingBalance) > 0 ? "BALANCE (UDHAAR):" : "BALANCE:"}</span>
              <span>
                Rs. {Number(activeReceipt.remainingBalance).toLocaleString()}
                {Number(activeReceipt.remainingBalance) <= 0 ? " (PAID)" : ""}
              </span>
            </div>
          </div>

          {/* Included Udhaar Invoices (if any) */}
          {activeReceipt.previousOrdersUdhaar && activeReceipt.previousOrdersUdhaar.length > 0 && (
            <div className="py-1.5 text-[9.5px] space-y-0.5 border-b border-dashed border-neutral-400">
              <span className="font-bold text-neutral-800 block">Pending Invoices Included:</span>
              {activeReceipt.previousOrdersUdhaar.map((p, idx) => (
                <div key={idx} className="flex justify-between text-red-700 font-semibold">
                  <span>#{p.invoiceNo} ({p.date}):</span>
                  <span>Rs. {Number(p.remainingBalance).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}

          {/* Centered Thank You */}
          <div className="text-center pt-2.5 pb-1 space-y-0.5 text-[10px]">
            <p className="font-black tracking-widest text-black">THANK YOU</p>
            <p className="text-[9px] text-neutral-600 font-semibold">Tijarat Me Barkat Ki Dua</p>
          </div>
        </div>

        {/* Modal Action Buttons */}
        <div className="bg-slate-900 p-3 rounded-b-2xl space-y-2 border-t border-slate-800 mt-2">
          {/* Main Direct WhatsApp button with direct PDF download link */}
          <button
            onClick={handleDirectWhatsApp}
            className="w-full py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/40 transition-all font-sans cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 text-white" />
            <span>Send WhatsApp Slip to {activeReceipt.phone || "Customer"}</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleDownloadPDF}
              disabled={isGeneratingPdf}
              className="py-2.5 px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 transition-colors font-sans cursor-pointer shadow-xs"
            >
              {isGeneratingPdf ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-950" />
                  <span>Creating PDF...</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF Slip</span>
                </>
              )}
            </button>

            <button
              onClick={handleWhatsAppShare}
              disabled={isSharingPdf}
              className="py-2.5 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-50 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors font-sans cursor-pointer"
              title="Attach PDF directly in WhatsApp share"
            >
              {isSharingPdf ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Preparing...</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Share PDF File</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
