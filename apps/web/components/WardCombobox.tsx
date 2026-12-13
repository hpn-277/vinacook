"use client";

import { Check, ChevronsUpDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { matches } from "@noodle/core/domain/fold";
import { HCMC_AREAS } from "@noodle/core/domain/hcmc-wards";

/**
 * HCMC phường/xã picker with search: type "ben thanh" or an old district ("go vap") instead of scrolling 168 wards.
 * Submits the ward as `name` through a hidden input.
 */
export function WardCombobox({ id, name, defaultValue, invalid }: { id: string; name: string; defaultValue: string; invalid?: boolean }) {
  const [open, setOpen] = useState(false);
  const [ward, setWard] = useState(defaultValue);
  const hidden = useRef<HTMLInputElement>(null);
  // ActionForm resets the form after a save; follow it like the native select did.
  useEffect(() => {
    const form = hidden.current?.form;
    const reset = () => setWard(defaultValue);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [defaultValue]);
  return (
    <>
      <input ref={hidden} type="hidden" name={name} value={ward} />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id={id} type="button" variant="outline" role="combobox" aria-expanded={open} aria-invalid={invalid || undefined} className="w-full justify-between font-normal">
            <span className={cn("truncate", !ward && "text-muted-foreground")}>{ward || "Chọn phường/xã"}</span>
            <ChevronsUpDown className="opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) min-w-72 p-0" align="start">
          {/* Each item's value carries its old district so "quan 1" or "go vap" finds its wards too. */}
          <Command filter={(value, search) => (matches(value, search) ? 1 : 0)}>
            <CommandInput placeholder="Gõ tên phường/xã hoặc quận cũ…" />
            <CommandList>
              <CommandEmpty>Không tìm thấy phường/xã</CommandEmpty>
              {HCMC_AREAS.map(({ area, wards }) => (
                <CommandGroup key={area} heading={area}>
                  {wards.map((w) => (
                    <CommandItem
                      key={w}
                      value={`${w} ${area}`}
                      onSelect={() => {
                        setWard(w);
                        setOpen(false);
                      }}
                    >
                      {w}
                      <Check className={cn("ml-auto", ward === w ? "opacity-100" : "opacity-0")} />
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </>
  );
}
