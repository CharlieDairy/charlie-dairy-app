"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { unstable_rethrow } from "next/navigation";

export const NOT_SENT =
  "Could not reach the server, so this was not saved. What you typed is still here. Check the connection and press Save again.";

/**
 * useActionState for data-entry forms, so an error never throws away what was typed.
 *
 * React clears a form's boxes after <form action={...}> finishes, even when the save came back with an error. This
 * sends the form through onSubmit instead and clears it only after a successful save. A lost connection becomes a
 * message on the form rather than an error screen.
 *
 *   const [state, onSubmit, isPending] = useKeptForm<FormState>(saveThing, undefined);
 *   <form method="post" onSubmit={onSubmit}>
 */
export function useKeptForm<S>(action: (prev: S, formData: FormData) => Promise<S>, initial: S) {
  const [state, dispatch, isPending] = useActionState<S, FormData>(async (prev, formData) => {
    try {
      return await action(prev as S, formData);
    } catch (e) {
      unstable_rethrow(e); // redirects (e.g. an expired sign-in) must still happen
      console.error("[form] save request failed", e);
      return { success: false, message: NOT_SENT, errors: [], insertedCount: 0 } as S;
    }
  }, initial as Awaited<S>);
  const submitted = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    if ((state as { success?: boolean } | undefined)?.success) submitted.current?.reset();
  }, [state]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitted.current = event.currentTarget;
    const formData = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => dispatch(formData));
  };

  return [state, onSubmit, isPending] as const;
}
