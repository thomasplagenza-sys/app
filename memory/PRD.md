# Remodel Pro — PRD

## Original Problem Statement
Build a website to quote and invoice remodeling projects. Multi-user access for sales reps, managers, and admins. Quotes attach onto a contract. Editable product/service database (admin only). Itemized prices NOT visible on the quote sheet — only total retail, discount %, and agreed sales price.

## Architecture
- **Backend**: FastAPI + MongoDB (Motor). JWT auth + httpOnly cookies + Bearer token. ReportLab + pypdf for PDF generation/merging. Emergent object storage for contract PDFs and product photos.
- **Frontend**: React 19 + React Router 7 + Tailwind + shadcn primitives + sonner toasts + lucide-react icons.
- **Theme**: Organic & Earthy light theme (forest green #2B4C3B, terracotta #C07C5B) using Manrope (headings) + IBM Plex Sans (body/tabular).

## User Personas
- **Admin**: Full access. Manages users, products, contract templates. Unlimited discount.
- **Manager**: Creates quotes/invoices, sees all team quotes. Max 20% discount.
- **Sales Rep**: Creates and edits only their own quotes. Max 10% discount.

## Core Requirements (Static)
1. Role-based JWT auth (admin / manager / sales_rep)
2. Admin-editable product catalog with categories + unit types (each / sq_ft / linear_ft / hour)
3. Quote builder: customer info, line items, total-based discount %, internal notes
4. Customer-facing quote sheet hides itemized prices — only Description, Category, Quantity columns; only Total Retail / Discount % / Agreed Sales Price summary
5. Discount applied to TOTAL retail (not per line)
6. PDF generation: quote sheet + appended contract (default terms OR admin-uploaded PDF template)
7. Invoice generation from accepted quote; manual offline payment tracking
8. Pipeline dashboard with status counts and totals

## Implemented (2026-02-29)
- Auth: register, login (Bearer + cookie), logout, /auth/me, brute-force lockout, admin seeding
- Users CRUD (admin)
- Products CRUD (admin) **with photo upload (JPG/PNG/WEBP ≤5MB)**, categories endpoint
- Quotes: create, list (role-filtered), get, edit, status updates, delete, stats
- PDF: ReportLab quote sheet (no itemized prices, includes product photos in scope table) + default contract terms OR uploaded template PDF, merged via pypdf
- Contract templates: upload/list/soft-delete (admin), stored in Emergent object storage
- Invoices: auto-create from accepted quote, list, detail, record payments, paid/partial/unpaid status
- Discount caps enforced server-side per role
- Dashboard with pipeline stats and recent quotes
- Product photos visible in: products table, quote-builder catalog cards, quote-builder summary line items, customer quote sheet scope table, and generated PDF

## Backlog (P1/P2)
- **P1**: Send-quote-by-email (Resend integration) with public read-only customer link
- **P1**: Multiple photos per product (gallery)
- **P1**: Customer signature capture (e-sign) flow
- **P2**: Activity timeline per quote (created, sent, viewed, accepted)
- **P2**: Stripe/Razorpay online invoice payments
- **P2**: Per-quote markup overrides for premium projects
- **P2**: CSV export of quotes/invoices

## Next Tasks
- Add e-signature + email-quote-to-customer flow (P1)
- Multi-photo product galleries (P1)
