import { EnsoRing } from "@/components/ui/EnsoRing";
import { Seal } from "@/components/ui/Seal";
import { APP_NAME_JP } from "@/lib/config";

/** The Karori mark: a rose ensō, signed with a vermilion カロリ seal. */
export function Logo({ size = 112 }: { size?: number }) {
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <EnsoRing progress={1} size={size} width={size * 0.11} seed={3} color="var(--color-kcal)" trackOpacity={0} label="" />
      <Seal text={APP_NAME_JP} size={Math.round(size * 0.2)} className="absolute -bottom-1 -right-3 rotate-[3deg]" />
    </div>
  );
}
