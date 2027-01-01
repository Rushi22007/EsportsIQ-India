# Product Requirements
## Problem
Indian competitive players lack a trusted record of performance, clear guidance on improving, and an easy way to find teams and tournaments.

## Goals
1. Trusted player profiles built from reviewed match data.
2. Understandable performance analytics and coaching.
3. Team building and tournament management.
4. Revenue from sponsorship, ads and later premium services.

## Users
Player, Team Manager, Coach/Captain, Tournament Organiser, Scout, Admin.

## MVP (version 1)
- Register, log in, player profile with BGMI ID
- Create a team, invite and accept members
- Create a tournament (league/group stage), register teams
- Submit results with scorecard, admin verifies
- Leaderboard from approved data only
- Basic statistics and rule-based coaching tips
- Labelled ad slots and partnership enquiry form

## Not in MVP
Video AI, LLM coaching, automatic game data import, payments, other games, double elimination and brackets.

## Key requirements
- Every statistic shows its sample size and verification status.
- No fabricated players, sponsors, results or testimonials.
- Public registration can never create an admin.
- Private player data is never shown to scouts without consent.
- Works on mobile browsers.

## Acceptance
A player can register, join a team, play in a tournament, and see an admin-verified result appear in their statistics and the leaderboard.

## Proposed success measures (3 months after launch)
100 registered players, 20 teams, 3 completed tournaments, over 90% of submissions reviewed within 48 hours.

## Risks and open questions
- No assumed public BGMI API: data is submitted manually, so fraud checks matter.
- Players under 18: Indian data protection law (DPDP Act) requires verifiable parental consent for children. Get advice on timing and method.
- Entry fees and prize pools: get legal advice under current Indian online gaming law before taking money.
- Check the game publisher's tournament and brand-use rules.
