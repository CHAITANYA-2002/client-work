"use client";

import { ImagePlus, X } from "lucide-react";
import { useToast } from "../../ui";
import { shrinkPhoto } from "./photo";

/** A photo slot: shows the picture, or a button to choose one. */
export function PhotoPick({ label, value, onChange, disabled, tall }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean; tall?: boolean }) {
  const toast = useToast();
  const pick = async (file: File | undefined) => {
    if (!file) return;
    try {
      onChange(await shrinkPhoto(file));
    } catch (e) {
      toast(e instanceof Error ? e.message : "That photo didn't work.", true);
    }
  };
  return (
    <div>
      <span className="label">{label}</span>
      <div className={`relative overflow-hidden rounded-lg border border-dashed border-line bg-mist ${tall ? "aspect-[4/5]" : "aspect-[300/260]"}`}>
        {value ? <img src={value} alt={label} className="h-full w-full object-cover" /> : (
          <span className="flex h-full flex-col items-center justify-center gap-1 text-sm text-pencil"><ImagePlus className="h-6 w-6" /> Choose photo</span>
        )}
        {!disabled && <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={label} className="absolute inset-0 cursor-pointer opacity-0" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />}
        {value && !disabled && (
          <button type="button" aria-label={`Remove ${label}`} onClick={() => onChange("")} className="absolute right-2 top-2 rounded-full bg-white p-1.5 shadow"><X className="h-4 w-4" /></button>
        )}
      </div>
    </div>
  );
}
