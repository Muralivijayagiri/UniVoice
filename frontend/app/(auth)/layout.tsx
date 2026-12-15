import { AudioLines, Check, ShieldCheck, Sparkles } from "lucide-react";
import { Toaster } from "sonner";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Toaster position="top-center" />
      <main className="relative grid h-dvh min-h-dvh w-full grid-cols-1 overflow-hidden bg-background text-foreground lg:grid-cols-[52%_48%]">
        <section className="relative z-10 grid h-full min-h-0 w-full place-items-center overflow-hidden px-6 py-7 sm:px-10 lg:px-14 xl:px-20">
          <div className="mx-auto w-full max-w-md">
            <div className="mb-10 flex items-center gap-3 lg:hidden">
              <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <AudioLines className="size-5" strokeWidth={2.2} />
              </div>
              <div>
                <div className="text-lg font-semibold tracking-tight">
                  UniVoice
                </div>
                <div className="text-xs text-muted-foreground">
                  Student outreach workspace
                </div>
              </div>
            </div>

            <div className="mb-7 inline-flex w-fit items-center gap-2 rounded-full border border-border/60 bg-card/70 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm">
              <ShieldCheck className="size-3.5 text-primary" />
              Secure account access
            </div>
            <div className="flex flex-col gap-3">{children}</div>
          </div>
        </section>

        <aside className="relative hidden h-full min-h-0 overflow-hidden border-l border-border/50 bg-sidebar/50 lg:flex">
          <div
            aria-hidden="true"
            className="absolute -right-24 -top-28 size-[32rem] rounded-full bg-primary/5 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="absolute -bottom-36 -left-24 size-[30rem] rounded-full bg-primary/5 blur-3xl"
          />

          <div className="relative mx-auto flex h-full w-full max-w-2xl flex-col justify-center overflow-y-auto px-12 py-10 xl:px-20">
            <div className="mb-10 flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
                <AudioLines className="size-5" strokeWidth={2.2} />
              </div>
              <div>
                <div className="text-lg font-semibold tracking-tight">
                  UniVoice
                </div>
                <div className="text-xs text-muted-foreground">
                  Student outreach workspace
                </div>
              </div>
            </div>

            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-border/60 bg-card/60 px-3 py-1.5 text-xs font-medium text-muted-foreground">
              <Sparkles className="size-3.5 text-primary" />
              Campus voice operations
            </div>

            <h2 className="mt-7 max-w-xl text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">
              Every student conversation, in one /workspace.
            </h2>
            <p className="mt-5 max-w-lg text-base leading-7 text-muted-foreground">
              Organize student information, prepare outreach campaigns, and keep
              communication easy to follow.
            </p>

            <div className="mt-10 rounded-2xl border border-border/60 bg-card/70 p-5 shadow-[var(--shadow-card)] backdrop-blur-sm xl:p-6">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl border border-border/60 bg-background text-primary">
                  <AudioLines className="size-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold">UniVoice workspace</p>
                  <p className="text-xs text-muted-foreground">
                    From student records to campaign outcomes
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-3">
                {["Student records", "Voice campaigns", "Call history"].map(
                  (item) => (
                    <div
                      className="min-h-24 rounded-xl border border-border/50 bg-background/70 p-3"
                      key={item}
                    >
                      <div className="mb-3 flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <Check className="size-3.5" />
                      </div>
                      <p className="text-xs font-medium text-foreground/90">
                        {item}
                      </p>
                    </div>
                  )
                )}
              </div>

              <div
                aria-hidden="true"
                className="mt-6 flex h-10 items-center justify-center gap-1.5"
              >
                {[14, 22, 12, 30, 18, 36, 26, 16, 28, 34, 20, 24].map(
                  (height) => (
                    <span
                      className="w-1 rounded-full bg-primary/35"
                      key={height}
                      style={{ height }}
                    />
                  )
                )}
              </div>
            </div>

            <p className="mt-6 text-xs text-muted-foreground/70">
              Designed to keep outreach organized, considered, and easy to
              review.
            </p>

            <p className="mt-8 text-xs text-muted-foreground/70">
              UniVoice · Clear, thoughtful communication for every campus.
            </p>
          </div>
        </aside>
      </main>
    </>
  );
}
