import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import {
  Hammer,
  Shield,
  Award,
  Users as UsersIcon,
  Wrench,
  HeartHandshake,
  ArrowRight,
  Mail,
  Phone,
  MapPin,
} from "lucide-react";

const Value = ({ icon: Icon, title, copy }) => (
  <div className="flex gap-4">
    <div className="w-11 h-11 shrink-0 rounded-md bg-[#F3F0EA] flex items-center justify-center text-[#2B4C3B]">
      <Icon size={20} />
    </div>
    <div>
      <div className="font-heading font-bold text-lg">{title}</div>
      <p className="text-sm text-[#57534E] mt-1 leading-relaxed">{copy}</p>
    </div>
  </div>
);

const Stat = ({ value, label }) => (
  <div className="border-l-2 border-[#C07C5B] pl-4">
    <div className="font-heading text-4xl font-extrabold text-[#2B4C3B] tabular">{value}</div>
    <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold mt-1">{label}</div>
  </div>
);

export default function AboutPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const ctaHref = user ? "/quotes/new" : "/login";

  return (
    <div className="min-h-screen bg-[#F9F8F6] app-paper" data-testid="about-page">
      {/* Top bar */}
      <header className="bg-white border-b border-[#E5E0D8]">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3" data-testid="about-home-link">
            <div className="w-10 h-10 rounded-md bg-[#2B4C3B] text-white flex items-center justify-center">
              <Hammer size={18} />
            </div>
            <div>
              <div className="font-heading font-bold leading-none">Remodel Pro</div>
              <div className="text-xs text-[#57534E] mt-1">Quote &amp; Contract Suite</div>
            </div>
          </Link>
          <nav className="flex items-center gap-2">
            <Link
              to="/about"
              className="px-3 py-1.5 text-sm font-medium text-[#1C1917] hover:bg-[#F3F0EA] rounded-md"
            >
              About
            </Link>
            <button
              onClick={() => navigate(user ? "/" : "/login")}
              data-testid="about-cta-top"
              className="bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-4 py-2 rounded-md text-sm font-medium"
            >
              {user ? "Open Dashboard" : "Sign In"}
            </button>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-6 pt-16 pb-12 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-[#C07C5B] font-bold">
            About Remodel Pro
          </div>
          <h1 className="font-heading text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-[1.05] mt-3">
            Craftsman-grade homes deserve a quoting workflow that matches.
          </h1>
          <p className="text-[#57534E] mt-5 leading-relaxed text-base">
            Remodel Pro is a quoting, contracting, and invoicing platform built from the floor up
            for remodeling companies. We help kitchen, bath, flooring, and full-home renovation
            teams turn site visits into signed contracts — without the spreadsheets, the email
            chains, or the printed PDFs.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              to={ctaHref}
              data-testid="about-cta-primary"
              className="inline-flex items-center gap-2 bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-6 py-3 rounded-md font-medium"
            >
              {user ? "Start a quote" : "Sign in to get started"} <ArrowRight size={16} />
            </Link>
            <a
              href="#contact"
              className="inline-flex items-center gap-2 bg-white border border-[#E5E0D8] hover:bg-[#F3F0EA] text-[#1C1917] px-6 py-3 rounded-md font-medium"
            >
              Get in touch
            </a>
          </div>
          <div className="mt-10 grid grid-cols-3 gap-6">
            <Stat value="12+" label="Years in trade" />
            <Stat value="2,400" label="Quotes built" />
            <Stat value="94%" label="Quote-to-close" />
          </div>
        </div>

        <div className="relative">
          <div
            className="aspect-[5/6] rounded-md bg-cover bg-center shadow-md"
            style={{
              backgroundImage:
                "url(https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NDh8MHwxfHNlYXJjaHwxfHxraXRjaGVuJTIwcmVtb2RlbHxlbnwwfHx8fDE3ODAwMTk2NzN8MA&ixlib=rb-4.1.0&q=85)",
            }}
            aria-label="Modern kitchen remodel"
          />
          <div className="absolute -bottom-6 -left-6 bg-white border border-[#E5E0D8] rounded-md p-5 max-w-[260px] shadow-sm hidden md:block">
            <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">
              Built for the trade
            </div>
            <div className="font-heading font-bold mt-2 text-[#1C1917]">
              "Signed three jobs on the spot last month using the in-person signature pad."
            </div>
            <div className="text-xs text-[#57534E] mt-2">— Project Consultant, Bay Area</div>
          </div>
        </div>
      </section>

      {/* Mission */}
      <section className="bg-white border-y border-[#E5E0D8] py-16">
        <div className="max-w-6xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-[#C07C5B] font-bold">
              Our Mission
            </div>
            <h2 className="font-heading text-3xl sm:text-4xl font-extrabold mt-3 leading-tight">
              Give every remodeler the tools a national builder has — without the overhead.
            </h2>
          </div>
          <p className="text-[#57534E] leading-relaxed text-base">
            We've worked alongside remodeling crews long enough to know what slows you down: chasing
            signatures, rebuilding the same Excel quote every Monday, and trying to negotiate price
            without a clean discount story for the homeowner. Remodel Pro replaces all of that with
            one fast, beautiful, role-aware workspace — itemized prices stay private, the negotiated
            sales price stays clear, and your contract comes attached automatically.
          </p>
        </div>
      </section>

      {/* Values */}
      <section className="max-w-6xl mx-auto px-6 py-16">
        <div className="text-xs uppercase tracking-[0.2em] text-[#C07C5B] font-bold">
          What we stand for
        </div>
        <h2 className="font-heading text-3xl sm:text-4xl font-extrabold mt-3">
          Built around the way the trade actually works.
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-10 mt-10">
          <Value
            icon={Shield}
            title="Private by default"
            copy="Itemized prices are never exposed to the customer. The quote shows total retail, the negotiated discount, and the agreed sales price — nothing else."
          />
          <Value
            icon={Wrench}
            title="Made for crews on the ground"
            copy="Mobile-first quote builder, in-person signature capture, and a public signing link the homeowner can open on their phone."
          />
          <Value
            icon={UsersIcon}
            title="Role-aware negotiation"
            copy="Sales reps cap at 10% discount, managers at 20%, admins unlimited. Negotiate confidently without giving away the floor."
          />
          <Value
            icon={Award}
            title="Quote + contract, together"
            copy="Generate a single PDF that includes your scope of work AND your contract terms — or attach your own master service agreement."
          />
          <Value
            icon={HeartHandshake}
            title="Customer-first signing"
            copy="Homeowners review the scope on a beautiful, branded page and sign electronically. No printer required, no PDF email back-and-forth."
          />
          <Value
            icon={Hammer}
            title="From bid to invoice"
            copy="Accept a quote and one click converts it to an invoice with payment tracking — keeping accepted projects from falling through the cracks."
          />
        </div>
      </section>

      {/* Services */}
      <section className="bg-white border-y border-[#E5E0D8] py-16">
        <div className="max-w-6xl mx-auto px-6">
          <div className="text-xs uppercase tracking-[0.2em] text-[#C07C5B] font-bold">
            What we remodel
          </div>
          <h2 className="font-heading text-3xl sm:text-4xl font-extrabold mt-3">
            From kitchens to whole-home renovations.
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-6 mt-10">
            {[
              "Kitchen Remodels",
              "Bathroom Remodels",
              "Flooring",
              "Electrical",
              "Plumbing",
              "Whole-Home",
            ].map((label) => (
              <div
                key={label}
                className="border border-[#E5E0D8] rounded-md p-4 text-center hover:border-[#2B4C3B] transition-colors"
              >
                <div className="font-heading font-bold text-[#1C1917]">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="max-w-6xl mx-auto px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
          <div>
            <div className="text-xs uppercase tracking-[0.2em] text-[#C07C5B] font-bold">
              Get in touch
            </div>
            <h2 className="font-heading text-3xl sm:text-4xl font-extrabold mt-3 leading-tight">
              Ready to put your quotes on autopilot?
            </h2>
            <p className="text-[#57534E] mt-4 leading-relaxed">
              Whether you're a one-truck operation or a 20-person remodeling firm, we'd love to
              walk you through the workspace and help you set up your product catalog.
            </p>
          </div>
          <div className="bg-white border border-[#E5E0D8] rounded-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-md bg-[#F3F0EA] flex items-center justify-center text-[#2B4C3B] shrink-0">
                <Mail size={16} />
              </div>
              <div>
                <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">
                  Email
                </div>
                <div className="font-semibold">hello@remodelpro.example</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-md bg-[#F3F0EA] flex items-center justify-center text-[#2B4C3B] shrink-0">
                <Phone size={16} />
              </div>
              <div>
                <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">
                  Phone
                </div>
                <div className="font-semibold">(555) 010-2026</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-md bg-[#F3F0EA] flex items-center justify-center text-[#2B4C3B] shrink-0">
                <MapPin size={16} />
              </div>
              <div>
                <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">
                  Studio
                </div>
                <div className="font-semibold">By appointment · Pacific Northwest</div>
              </div>
            </div>
            <Link
              to={ctaHref}
              data-testid="about-cta-bottom"
              className="block w-full text-center bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-4 py-2.5 rounded-md font-medium mt-2"
            >
              {user ? "Open the workspace" : "Sign in"}
            </Link>
          </div>
        </div>
      </section>

      <footer className="bg-[#2B4C3B] text-white/80 py-8">
        <div className="max-w-6xl mx-auto px-6 flex flex-wrap justify-between gap-4 text-sm">
          <div>© {new Date().getFullYear()} Remodel Pro. All rights reserved.</div>
          <Link to="/about" className="hover:text-white">
            About
          </Link>
        </div>
      </footer>
    </div>
  );
}
