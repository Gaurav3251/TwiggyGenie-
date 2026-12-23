import { LoginForm } from "@/features/auth/components/LoginForm";
import { ProfileFields } from "@/features/profile/components/ProfileFields";
import { toPayload, useProfileForm } from "@/features/profile/form";
import type { User } from "@/types";

export function LoginPage({ onLogin }: { onLogin: (user: User) => void }) {
  const [profile, setProfile] = useProfileForm();
  return (
    <main className="mx-auto w-full max-w-md space-y-3 overflow-y-auto">
      <LoginForm onLogin={onLogin} profile={toPayload(profile)} profileFields={<ProfileFields form={profile} onChange={setProfile} />} />
    </main>
  );
}
