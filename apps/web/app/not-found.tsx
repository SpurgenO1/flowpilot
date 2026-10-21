import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Stamp } from "@/components/paper/marks";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <Logo />
      <div className="mt-12">
        <Stamp tilt={-6} className="!text-[18px]">
          File not traced
        </Stamp>
      </div>
      <h1 className="display mt-8 text-[2rem] text-ink">This file seems to have been misplaced.</h1>
      <p className="mt-2 max-w-md text-[15px] text-ink-2">Which is exactly the problem FlowPilot exists to fix. Check the address, or sign in to your desk.</p>
      <Button asChild className="mt-6">
        <Link href="/login">Go to my desk</Link>
      </Button>
    </div>
  );
}
