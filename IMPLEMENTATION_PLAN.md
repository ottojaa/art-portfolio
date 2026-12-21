# Implementation Plan

## Phase 1: Foundation

- Next.js App Router scaffold
- Kysely database layer
- SQL migrations scoped to `art_portfolio`
- Google Auth.js sign-in
- Admin role bootstrap via `ADMIN_EMAILS`

## Phase 2: Core Portfolio

- Posts table and public gallery
- Artwork detail pages
- Local image upload endpoint
- Admin post creation and publish state controls

## Phase 3: Layout System

- Pages and blocks schema
- Block renderer for `hero`, `text`, `gallery`, and `banner`
- Admin page/block creation shell

## Phase 4: Wishlist

- Heart button on artwork detail pages
- Anonymous wishlist cookie
- Signed-in wishlist ownership
- Admin wishlist count dashboard

## Phase 5: Polish

- Drag-and-drop ordering for blocks and images
- Framer Motion scroll reveals and image transitions
- SEO metadata per artwork
- Thumbnail processing and storage backend hardening
