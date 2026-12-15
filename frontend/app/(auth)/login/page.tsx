"use client";

import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";

import { AuthForm } from "@/components/chat/auth-form";
import { SubmitButton } from "@/components/chat/submit-button";
import { toast } from "@/components/chat/toast";

export default function Page() {
  const [email, setEmail] = useState("");
  const [isSuccessful, setIsSuccessful] = useState(false);
  const [isPending, setIsPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const submittedEmail = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    setEmail(submittedEmail);
    setIsPending(true);

    try {
      const result = await signIn("credentials", {
        email: submittedEmail,
        password,
        callbackUrl: "/",
        redirect: false,
      });

      if (!result || result.error) {
        toast({ description: "Invalid email or password.", type: "error" });
        return;
      }

      setIsSuccessful(true);
      window.location.assign(result.url || "/");
    } catch {
      toast({
        description: "Sign-in could not complete. Check that the local database is running and try again.",
        type: "error",
      });
    } finally {
      setIsPending(false);
    }
  };

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Welcome back</h1>
      <p className="text-sm text-muted-foreground">
        Sign in to open your UniVoice workspace.
      </p>
      <AuthForm onSubmit={handleSubmit} defaultEmail={email}>
        <SubmitButton isPending={isPending} isSuccessful={isSuccessful}>Sign in</SubmitButton>
        <p className="text-center text-[13px] text-muted-foreground">
          Need access? Contact your administrator.
        </p>
      </AuthForm>
    </>
  );
}
