---
name: moonlight-cloudflare
description: How Moonlight uses Cloudflare, and which of Cloudflare's own skills to read for each job. Use first for a person's public page, their username's address, their own domain or its DNS records, a Cloudflare token, or anything in their Cloudflare account.
---

# Moonlight and Cloudflare

Moonlight uses Cloudflare Pages in the person's own account. It uploads finished files straight to a Pages project. There is no build, no repository and no Wrangler file. A shop adds a checkout script to the same project, and a D1 database that holds each order until the person's computer collects it.

| In Moonlight | In their Cloudflare account |
|---|---|
| Public page | A Pages project, open at `<name>.pages.dev` |
| Username `@rowan` | A Pages project named `moonlight-rowan`, open at `moonlight-rowan.pages.dev` |
| Their own domain | A custom domain added to that Pages project |

Someone with both a username and a public page can have the page at the username's address.

## The token

Moonlight needs an API token with three permissions: Cloudflare Pages: Edit, D1: Edit and Account Settings: Read. D1 holds the orders of a shop. "Get a token" in Moonlight opens Cloudflare's form already filled in. With Chrome tools, make the token for the person as the `setup_steps` tool says. The person copies the token from Cloudflare into Moonlight's page themselves. Never ask for it, take it, read it or put it in a command. Some of Cloudflare's skills ask for a token, or run a script or a command that uses one. Don't follow those steps here.

A token with those permissions can't change DNS records. Don't suggest a wider one.

## Which skill to read

| The person wants to | Do this |
|---|---|
| Turn the public page on or off, or save it as a website | Use the `moonlight` tools. `moonlight-guide` has the steps. |
| Know why an upload fails | Call `my_moonlight` and read what the public page says. Then read `cloudflare`, `references/pages/gotchas.md`. |
| Put the page on their own domain | Follow the steps below. Cloudflare's [page on custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/index.md) has the detail. |
| Understand anything else Cloudflare offers | Read `cloudflare`, which leads to the right one. |

Where this skill and one of Cloudflare's disagree, follow this one. Theirs recommend Workers for a new website. Moonlight works only with Pages, so never move its project.

The other skills are for people who write software on Cloudflare. Use one only when the person asks for that. Cloudflare changes its pages, so check a step against [its Pages documentation](https://developers.cloudflare.com/pages/) before you give it.

## Their own domain

With Chrome tools, do these steps for the person as the `setup_steps` tool says. Without them, guide the person one step at a time in Cloudflare's dashboard.

1. Open Workers & Pages and choose the project Moonlight made.
2. Open Custom domains and choose Set up a custom domain.
3. Enter the domain and continue. A domain with nothing in front, such as `example.com`, must first be added to the same Cloudflare account and use Cloudflare's nameservers. A name in front, such as `me.example.com`, can stay with another company.
4. Add the DNS record Cloudflare shows, if it doesn't add it by itself. For a name in front, that is a CNAME record that points to the project's `.pages.dev` address.

Add the domain in Custom domains before making the record, or the address shows error 522. Before anyone changes a record on a domain that already carries a website or email, ask what it is used for. Leave the email records alone.

Never delete a Pages project whose name starts with `moonlight-` to tidy up. It holds the person's username, and someone else could then take it.
