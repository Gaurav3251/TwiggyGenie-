import { DishArt } from "@/components/DishArt";
import { CUISINES } from "@/config/options";
import { LoginForm } from "@/features/auth/components/LoginForm";
import { ProfileFields } from "@/features/profile/components/ProfileFields";
import { toPayload, useProfileForm } from "@/features/profile/form";
import type { User } from "@/types";

export function LoginPage({ onLogin }: { onLogin: (user: User) => void }) {
  const [profile, setProfile] = useProfileForm();
  return (
    <main className="mx-auto grid w-full max-w-5xl items-start gap-6 pb-8 md:grid-cols-[1fr_1.1fr]">
      <div className="hidden rounded-3xl bg-glow p-8 md:sticky md:top-20 md:block">
        <p className="font-display text-4xl leading-tight font-semibold tracking-tight">Tell it once. Genie remembers what you can't eat.</p>
        <div className="mt-8 grid grid-cols-4 gap-3" aria-hidden="true">
          {CUISINES.map((c, i) => <DishArt key={c} cuisine={c} className={`w-full ${i % 2 ? "translate-y-3" : ""}`} />)}
        </div>
      </div>
      <LoginForm onLogin={onLogin} profile={toPayload(profile)} profileFields={<ProfileFields form={profile} onChange={setProfile} />} />
    </main>
  );
}
