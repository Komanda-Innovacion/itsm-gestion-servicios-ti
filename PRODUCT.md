# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

IT staff, administrators, and managers at la organización who oversee technology infrastructure. Primary users are helpdesk agents, asset managers, purchasing coordinators, and maintenance technicians. Managers use the dashboard for operational KPIs and decision support.

## Product Purpose

ITSM (Gestión de Servicios de TI) is an internal IT Service Management platform for la organización. It centralizes asset tracking, helpdesk ticketing, toner inventory management, purchase/invoice (CFDI) control, maintenance scheduling, newsletter distribution, meeting minutes, and follow-up agreements (acuerdos). The dashboard is the landing page that gives a real-time snapshot of the entire operation.

## Positioning

An all-in-one ITSM platform tailored for a Mexican enterprise that replaces scattered spreadsheets and email-based workflows with a unified, role-aware system. Its differentiation is depth across multiple IT domains (assets, tickets, toner, purchases, maintenance, meetings) under one authenticated roof with AI-assisted classification.

## Operating Context

Used during business hours in office environments across multiple business units. Both desktop (primary for data entry/management) and mobile (consultation, ticket updates). Spanish is the interface language. Users expect fast data loading, clear status indicators, and role-based access control. The system supports dark/light themes following system preference.

## Capabilities and Constraints

- Asset lifecycle tracking (types, locations, statuses, serial numbers)
- Helpdesk ticketing with AI classification, comments, attachments, satisfaction surveys
- Toner inventory tracking per business unit (orders, prints, costs, efficiency)
- Purchase management with CFDI invoice upload and lookup
- Maintenance scheduling (preventive/corrective) with execution tracking
- Newsletter creation and distribution with inbound email processing
- Meeting minutes with agenda, attendees, and linked agreements (acuerdos)
- AI assistant for chat and knowledge management
- PDF invoice data extraction
- Supabase backend with Edge Functions for email and push notifications
- Role-based access: admin, editor (technician), and read-only users
- PWA installable
- File attachments for tickets, purchases, and meetings

## Brand Commitments

Product name: "ITSM - Gestión de Servicios de TI". Spanish interface for all users. la organización is the parent organization. No existing brand guidelines or visual identity system are established beyond the current codebase implementation.

## Evidence on Hand

Full source code at `src/` with implemented pages, components, and services. All data is production Supabase-connected but the dashboard currently displays synthetic/aggregated stats. No marketing materials, brand guides, or design assets exist outside the implementation.

## Product Principles

1. Operational clarity over visual flourish — data legibility and scanability come first on every screen.
2. Role-aware presentation — show what each user needs, protect what they should not see.
3. Progressive disclosure — the dashboard surfaces KPIs and trends; detailed drill-down lives in dedicated sections.
4. Mobile-conscious — consultation and status checks work on phones; data entry is desktop-optimized.
5. Fail gracefully — loading states, empty states, and errors are designed, not an afterthought.

## Accessibility & Inclusion

System theme support (light/dark). Reduced motion preference respected. No product-specific accessibility standard has been defined.
