# Setting up Stripe and Cloudflare in the person's browser

Do these steps for the person in their own Chrome, up to the key itself. They sign in, copy each key and paste it into Moonlight. Without a tool that controls their Chrome, say that connecting Claude to Chrome lets you do this, and give them the steps from the guide.

## Rules

- Open only Stripe's and Cloudflare's own pages. Never open Moonlight's own page, at `localhost` or `127.0.0.1`. The person's approvals are there, and they are theirs alone.
- The person signs in, signs up, enters codes and passwords, accepts terms and proves who they are. Stop at each of these, say what is needed, and carry on once they say it is done.
- Before you press the button that makes a key or token, look at the page. It must show the permissions listed here and no others. Correct them if they differ.
- Say which account it is, and whether it is live or a sandbox. If they haven't said which one they want and the page shows several, ask. Moonlight works the same with both. A live key takes real money, and a sandbox key starts with `rk_test_`.
- Once you press that button, the key is on the page. Don't look at that tab again. Take no screenshot, and don't read, search, copy or type the key. If it reaches you anyway, say so and offer to replace it.
- Leave that tab open. Make a new tab for each key, then open its address there. Work only in tabs you made.
- Never change refunds, payouts, bank details, prices, DNS records or anything else that isn't in these steps.

## Stripe key

This one key covers paid posts, tips, subscriptions and a shop.

1. Open https://dashboard.stripe.com/apikeys/create?name=Moonlight&permissions%5B%5D=rak_payment_links_write&permissions%5B%5D=rak_checkout_session_read&permissions%5B%5D=rak_product_write&permissions%5B%5D=rak_plan_write&permissions%5B%5D=rak_subscription_read&permissions%5B%5D=rak_charge_read
2. Check the list: Payment Links, Products and Prices at write. Checkout Sessions, Subscriptions, and Charges and Refunds at read.
3. Press "Create key".
4. Tell the person to copy it and paste it into Moonlight, in Settings, under Payments. They choose a currency and press "Save key".

If the form opens empty, choose "Building your own integration", then "Custom permissions". Find each permission with the search box and set it.

For a sandbox, first choose it from the account menu at the top left, under "Switch to sandbox". Then open the address above.

## Checkout key

Only a shop needs this second key.

1. Open https://dashboard.stripe.com/apikeys/create?name=Moonlight%20checkout&permissions%5B%5D=rak_checkout_session_write
2. Check the list: Checkout Sessions at write, and nothing else.
3. Press "Create key".
4. Tell the person to copy it and paste it into Moonlight, in Profile, Shop, Settings, under Payments.

## Page where subscribers cancel

Only subscriptions need this link. It isn't a secret.

1. Open https://dashboard.stripe.com/settings/billing/portal
2. Check that "Cancel subscription" is on.
3. Press "Activate link".
4. Give the person the link. They paste it into Moonlight, in Settings, beside Subscriptions.

## Cloudflare token

A public page, a username and a shop all use this one token.

1. Open https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=%5B%7B%22key%22%3A%22page%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22account_settings%22%2C%22type%22%3A%22read%22%7D%2C%7B%22key%22%3A%22d1%22%2C%22type%22%3A%22edit%22%7D%5D&accountId=*&zoneId=all&name=Moonlight
2. Check the list: Cloudflare Pages and D1 at edit, and Account Settings at read. Under Account Resources, change "All accounts" to the one account the person wants to use.
3. Press "Continue to summary" or "Review token", then "Create token".
4. Tell the person to copy it and paste it into Moonlight, where it asks for a Cloudflare token.

## Their own domain for the public page

1. Open https://dash.cloudflare.com and choose the account that holds the page.
2. Open Workers & Pages, choose the project Moonlight made, then Custom domains.
3. Choose "Set up a custom domain" and enter the domain.
4. Show the person the DNS record Cloudflare is about to add. Add it once they agree. If the domain already has a website or email, ask what it is used for first, and leave its email records alone.

## At the end

Say what you made, in which account, and which tab holds each key. Say where each one goes in Moonlight, in the order they paste them.
