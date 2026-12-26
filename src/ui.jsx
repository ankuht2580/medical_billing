import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export const dateFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const istDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
export const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
export const formatDate = (date) => dateFormat.format(new Date(`${date}T00:00:00Z`));
export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

export function Dialog({ title, close, wide = false, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return (
    <dialog ref={ref} className={wide ? 'wide' : undefined} aria-labelledby="dialog-title" onClose={close}>
      <div className="dialog-heading">
        <h2 id="dialog-title">{title}</h2>
        <button className="icon-btn" onClick={() => ref.current.close()} aria-label="Close dialog"><X size={20} /></button>
      </div>
      {children}
    </dialog>
  );
}

export function downloadText(fileName, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
