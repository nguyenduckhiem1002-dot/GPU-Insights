"use client";

import { Heart, Plus, Check } from "lucide-react";
import { Button } from "@/components/ui";
import { useCompare, useFavorites } from "@/lib/client-store";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export function FavoriteCompareButtons({ slug }: { slug: string }) {
  const fav = useFavorites();
  const cmp = useCompare();
  const isFav = fav.has(slug);
  const inCmp = cmp.has(slug);
  return (
    <div className="flex items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          fav.toggle(slug);
          toast.success(isFav ? "Đã bỏ khỏi yêu thích" : "Đã thêm vào yêu thích");
        }}
      >
        <Heart className={cn("size-3.5", isFav ? "fill-[var(--danger)] text-[var(--danger)]" : "")} />
        {isFav ? "Đã yêu thích" : "Yêu thích"}
      </Button>
      <Button
        size="sm"
        variant={inCmp ? "primary" : "outline"}
        onClick={() => {
          const ok = cmp.toggle(slug);
          if (!ok) toast.error(`Chỉ so sánh tối đa ${cmp.max} GPU`);
        }}
      >
        {inCmp ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
        {inCmp ? "Trong so sánh" : "So sánh"}
      </Button>
    </div>
  );
}
