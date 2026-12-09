"use client";

import { useActionState } from "react";
import {
  signInWithMagicLink,
  signInWithPassword,
  type LoginState,
} from "@/app/login/actions";

const initial: LoginState = {};

export function LoginForm({
  next,
  authConfigured,
}: {
  next: string;
  authConfigured: boolean;
}) {
  const [passwordState, passwordAction, passwordPending] = useActionState(
    signInWithPassword,
    initial,
  );
  const [magicState, magicAction, magicPending] = useActionState(
    signInWithMagicLink,
    initial,
  );

  const error = passwordState.error || magicState.error;
  const message = magicState.message;

  return (
    <div className="mx-auto w-full max-w-md space-y-8">
      {!authConfigured ? (
        <div className="rounded-md border border-line bg-bg-elevated px-4 py-3 text-sm text-fg-muted">
          <p className="font-medium text-fg">Auth 시크릿 대기 중</p>
          <p className="mt-2 leading-relaxed">
            Supabase URL·Publishable Key가 아직 없습니다. 등록 전에는{" "}
            <a href="/hub" className="text-accent underline-offset-2 hover:underline">
              /hub
            </a>
            에서 mock 역할 전환으로 미리볼 수 있습니다.
          </p>
        </div>
      ) : null}

      <form action={passwordAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm text-fg-muted">
            이메일
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            disabled={!authConfigured || passwordPending}
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent disabled:opacity-50"
            placeholder="name@anyplan.me"
          />
        </div>
        <div>
          <label
            htmlFor="password"
            className="mb-1.5 block text-sm text-fg-muted"
          >
            비밀번호
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            disabled={!authConfigured || passwordPending}
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent disabled:opacity-50"
          />
        </div>
        <button
          type="submit"
          disabled={!authConfigured || passwordPending}
          className="w-full rounded-md bg-accent px-3 py-2.5 text-sm font-medium text-bg transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {passwordPending ? "로그인 중…" : "비밀번호로 로그인"}
        </button>
      </form>

      <div className="relative text-center text-xs text-fg-muted">
        <span className="bg-bg px-2">또는</span>
        <div className="absolute inset-x-0 top-1/2 -z-10 border-t border-line" />
      </div>

      <form action={magicAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <div>
          <label
            htmlFor="magic-email"
            className="mb-1.5 block text-sm text-fg-muted"
          >
            매직 링크용 이메일
          </label>
          <input
            id="magic-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            disabled={!authConfigured || magicPending}
            className="w-full rounded-md border border-line bg-bg-elevated px-3 py-2 text-sm text-fg outline-none focus:border-accent disabled:opacity-50"
            placeholder="name@anyplan.me"
          />
        </div>
        <button
          type="submit"
          disabled={!authConfigured || magicPending}
          className="w-full rounded-md border border-line px-3 py-2.5 text-sm text-fg transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
        >
          {magicPending ? "보내는 중…" : "이메일로 로그인 링크 받기"}
        </button>
      </form>

      {error ? (
        <p className="text-sm text-red-400" role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="text-sm text-accent" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}
