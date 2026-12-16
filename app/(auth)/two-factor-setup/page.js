"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

const APPS = [
  {
    name: "Google Authenticator",
    android: "https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2",
    ios: "https://apps.apple.com/app/google-authenticator/id388497605",
  },
  {
    name: "Microsoft Authenticator",
    android: "https://play.google.com/store/apps/details?id=com.azure.authenticator",
    ios: "https://apps.apple.com/app/microsoft-authenticator/id983156458",
  },
  {
    name: "Authy",
    android: "https://play.google.com/store/apps/details?id=com.authy.authy",
    ios: "https://apps.apple.com/app/authy/id494168017",
  },
];

const LINK = "text-sm font-medium text-primary underline-offset-4 hover:underline";

function Step({ number, title, children }) {
  return (
    <li className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-display text-base font-semibold">
        {number}. {title}
      </h2>
      <div className="mt-3 space-y-3">{children}</div>
    </li>
  );
}

// Secret generation + code verification happen server-side in
// /api/2fa/generate and /api/2fa/verify, so the TOTP secret is only ever
// written to `profiles.two_factor_secret` (encrypted) from trusted server
// code, never from the browser.
//
// Used both as the last step of sign-up and from Account (?from=account). It
// lives outside /dashboard on purpose: people have to switch to another app
// here, and the dashboard's away-logout would sign them out mid-setup.
export default function TwoFactorSetupPage() {
  const router = useRouter();
  const [fromAccount, setFromAccount] = useState(false);
  const [otpauthUrl, setOtpauthUrl] = useState(null);
  const [manualKey, setManualKey] = useState(null);
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setFromAccount(new URLSearchParams(window.location.search).get("from") === "account");
    (async () => {
      try {
        const res = await fetch("/api/2fa/generate", { method: "POST" });
        const data = await res.json().catch(() => ({}));
        if (res.status === 409) {
          // Already set up - never replace a working authenticator.
          setDone(true);
        } else if (!res.ok) {
          // Show the server's real reason when it gave one, instead of a vague message.
          setError(data.error || "Couldn't start setup. Refresh to try again.");
        } else {
          setOtpauthUrl(data.otpauth_url);
          setManualKey(data.manual_key);
        }
      } catch {
        setError("Couldn't start setup. Check your connection and refresh.");
      }
      setLoading(false);
    })();
  }, []);

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(manualKey);
      setCopied(true);
    } catch {
      setError("Couldn't copy. Press and hold the key to copy it.");
    }
  }

  async function handleVerify(e) {
    e.preventDefault();
    setError("");
    setVerifying(true);
    let res;
    let data = {};
    try {
      res = await fetch("/api/2fa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      data = await res.json().catch(() => ({}));
    } catch {
      setVerifying(false);
      setError("Couldn't reach the server. Check your connection and try again.");
      return;
    }
    setVerifying(false);
    if (!res.ok || !data.verified) {
      setError(data.error || "That code didn't match. Check your app and try again.");
      return;
    }
    // The user just proved who they are, so time spent in the authenticator app
    // must not count as "away" when they go back to the dashboard.
    try {
      window.localStorage.setItem("akiba_last_seen", String(Date.now()));
    } catch {
      /* storage blocked */
    }
    setDone(true);
    router.refresh();
  }

  if (done) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-6 py-12">
        <div className="w-full max-w-sm space-y-4 text-center" aria-live="polite">
          <CheckCircle2 size={56} className="mx-auto text-success" />
          <h1 className="font-display text-2xl font-semibold">Authenticator is set up</h1>
          <p className="text-sm text-muted-foreground">
            You&apos;ll enter a code from the app when you log in. You can now deposit and withdraw. Withdrawals also
            ask for your withdrawal PIN or biometrics.
          </p>
          <Button className="w-full" onClick={() => router.push("/dashboard/balance?action=deposit")}>
            Deposit
          </Button>
          <Button variant="outline" className="w-full" onClick={() => router.push("/dashboard/balance?action=withdraw")}>
            Withdraw
          </Button>
          <Link href={fromAccount ? "/dashboard/account" : "/dashboard"} className={`block ${LINK}`}>
            {fromAccount ? "Back to account" : "Go to dashboard"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen justify-center bg-background px-6 py-12">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-sm"
      >
        {fromAccount ? (
          <Link href="/dashboard/account" className={LINK}>
            Back to account
          </Link>
        ) : (
          <p className="text-sm font-medium text-primary">Step 2 of 2</p>
        )}
        <h1 className="mt-2 font-display text-2xl font-semibold">Set up your authenticator app</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          It gives you a new 6-digit code every 30 seconds, so your password alone can&apos;t open your money.
        </p>

        <ol className="mt-6 space-y-4">
          <Step number={1} title="Install an authenticator app">
            <p className="text-sm text-muted-foreground">Already have one? Go to step 2.</p>
            {APPS.map((app) => (
              <div key={app.name} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium">{app.name}</span>
                <span className="flex gap-4">
                  <a href={app.android} target="_blank" rel="noopener noreferrer" className={LINK}>
                    Android
                  </a>
                  <a href={app.ios} target="_blank" rel="noopener noreferrer" className={LINK}>
                    iPhone
                  </a>
                </span>
              </div>
            ))}
          </Step>

          <Step number={2} title="Link it to AKIBA">
            {loading ? (
              <div className="h-44 w-full animate-pulse rounded-lg bg-muted" />
            ) : otpauthUrl ? (
              <>
                <p className="text-sm text-muted-foreground">On this phone, tap the button and choose your app.</p>
                <a
                  href={otpauthUrl}
                  className="block rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-medium text-white"
                >
                  Open my authenticator app
                </a>
                <p className="text-sm text-muted-foreground">
                  Nothing opened? In the app, tap +, choose &ldquo;Enter a setup key&rdquo; and paste this key. Use
                  AKIBA as the account name and keep it time-based.
                </p>
                <p className="break-all rounded-lg bg-muted px-3 py-2 text-center font-mono text-sm">{manualKey}</p>
                <Button type="button" variant="outline" className="w-full" onClick={copyKey}>
                  {copied ? "Key copied" : "Copy key"}
                </Button>
                <p className="text-sm text-muted-foreground">Using another device? Scan this from your app.</p>
                <div className="flex justify-center">
                  <div className="rounded-lg bg-white p-3">
                    <QRCodeSVG value={otpauthUrl} size={176} />
                  </div>
                </div>
              </>
            ) : (
              <p role="alert" className="text-sm text-danger">{error}</p>
            )}
          </Step>

          <Step number={3} title="Enter the code">
            <form onSubmit={handleVerify} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="code">6-digit code shown for AKIBA</Label>
                <Input
                  id="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="000000"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="text-center text-lg tracking-[0.5em]"
                />
              </div>
              {error && otpauthUrl && <p role="alert" className="text-sm text-danger">{error}</p>}
              <Button type="submit" className="w-full" disabled={verifying || code.length !== 6 || !otpauthUrl}>
                {verifying ? "Verifying…" : "Verify and finish"}
              </Button>
            </form>
          </Step>
        </ol>
      </motion.div>
    </div>
  );
}
