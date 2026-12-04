import { Hero } from "@/components/marketing/Hero";
import { BentoFeatures } from "@/components/marketing/BentoFeatures";
import { HowItWorks } from "@/components/marketing/HowItWorks";
import { AccessibilityStrip } from "@/components/marketing/AccessibilityStrip";
import { FinalCta } from "@/components/marketing/FinalCta";

export default function MarketingPage() {
  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <Hero />
      <BentoFeatures />
      <HowItWorks />
      <AccessibilityStrip />
      <FinalCta />
    </div>
  );
}
