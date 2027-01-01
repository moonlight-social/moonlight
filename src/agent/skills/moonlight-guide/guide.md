# Moonlight user guide

This guide covers Moonlight 0.10.0.

## What Moonlight is

Moonlight is a private messenger and social media platform that runs on your own computer. Your posts, messages, contacts and files are kept there. Your computer sends them directly to the computers of the people you choose, over a network called Holepunch.

There is no Moonlight account, no sign-up and no central list of people. The people who make Moonlight run no server that holds your posts or messages. Moonlight is free, and its source code is public under the MIT licence.

Moonlight works only while it is running on your computer. A connection can message or call you only when both computers are on and Moonlight is running on both. Your followers can still get your posts while your computer is off, from people who help share them or from your public page.

This is an early version. The section named Limits lists what it can't do.

## Install Moonlight

Moonlight runs on a Mac, on Windows and on Linux. It needs a free program called Node, version 26 or later. You can't install Moonlight on a phone, but a phone can open the Moonlight on your computer. See "Use Moonlight from another device".

**With Claude:** Claude Code in the Claude desktop app can install Moonlight for you.

1. Download [Moonlight](https://github.com/moonlight-social/moonlight/archive/refs/heads/main.zip). Don't unzip it.
2. In the Claude desktop app, open the Code tab and start a new session. Drop the zip into it.
3. Send: `Install and start Moonlight`

Claude asks before it installs Node, if you need it. Then Moonlight opens in your browser. This has been tested in Claude Code on desktop only.

**By hand:** follow these steps.

1. Install Node 26 or later from [nodejs.org](https://nodejs.org). You do this once.
2. Download [Moonlight](https://github.com/moonlight-social/moonlight/archive/refs/heads/main.zip) and unzip it. You get a folder named `moonlight-main`. Put it where you want to keep it.
3. Open the start file for your system, as described below.

**On a Mac:** right-click `Start Moonlight.command` and choose Open. The first time, macOS asks you to confirm.

**On Windows:** double-click `Start Moonlight.bat`. If Windows shows a warning, choose "More info", then "Run anyway".

**On Linux:** open a terminal in the folder and run `sh "Start Moonlight.command"`.

The first start sets Moonlight up. It needs the internet and takes under a minute. Then Moonlight opens in your browser.

If you prefer a terminal, run `npm ci --ignore-scripts` in the folder, then `npm start`. Moonlight prints your private link. Open that link in your browser.

## Start and stop Moonlight

Open the same start file each time you want to use Moonlight. A window opens and stays open. Keep it open while you use Moonlight.

To stop Moonlight, close that window, or press Ctrl+C in it. Nobody can reach you until you start it again.

You can close the browser page and leave Moonlight running. To come back, open `http://localhost:8871` in the same browser. Other people see you as online only while the page is open. To stay online with the page closed, tick "Stay visible when the browser is closed" on the Privacy screen.

## Your first five minutes

1. Enter your name and press Continue. This is the name other people see.
2. Open Profile and press Edit. Add a short description, because you need one before you can search.
3. Reserve your username before someone else does. See "Reserve your username".
4. Open Search and add a topic, or make a private code to give to one person.
5. Press "Ask to connect" beside someone you want to talk to. Once they accept, they appear in Contacts and in Messages.
6. Open Home and press "New post" to share your first post with your connections.

## Your profile

Open Profile and press Edit to change what people see about you. Press Save when you finish.

- **Name:** up to 40 characters.
- **Title:** up to 80 characters, such as "Printmaker".
- **About you:** up to 280 characters.
- **Topics:** up to 10, with commas between them.
- **Photo and Background:** a JPEG, PNG or WebP picture for each.

Anyone who searches one of your topics sees your name and your description. Write there only what a stranger may read. Your photo, background and title are shown only to people you are connected to and people who follow you.

## Reserve your username

A username, such as `@rowan`, leads people to you and nobody else. The first person to register a name holds it. The name is a free web address in your own Cloudflare account, such as `moonlight-rowan.pages.dev`, so there is no central list of names.

You need Moonlight on your computer and a free Cloudflare account. If you don't have Moonlight yet, see "Install Moonlight".

1. Open Settings on your computer and press "Register username".
2. Type the name you want. Use 2 to 30 letters a to z, numbers and single dashes.
3. Press "Get a token", then "Open Cloudflare". Sign in, or sign up free.
4. In Cloudflare, press "Continue to summary", then "Create token". Copy the token.
5. Go back to Moonlight, paste the token and press Register.

If Moonlight asks for a Cloudflare account, your sign-in has more than one. Choose the one that should hold the name. If it says "Taken", someone else has the name, so try another. If it says the name looks taken, "Try anyway" checks with Cloudflare.

Your username gets a small public page with your name, photo and description. To leave those off, untick "Show my name, photo and description" in Profile. People can find you by username while your computer is off.

In Profile, "Copy username" and "Copy link" give you something to put on your website and your other profiles. "Add website" lets people check that a website is yours. Put your username link on that website's home page first.

To change your name, press the pencil beside Username in Profile. Your old name still finds you, and you can keep one old name. To give a name up, press the bin beside it. Someone else could then take it. Give up the old name before you change again.

A username says who holds the name now. It doesn't prove who they are, so compare it with the one on a website you trust.

## Use more than one account

You can keep separate accounts on one computer, such as one for friends and one for your work. Each has its own name, photo, contacts, messages, posts and username.

1. On your computer, press your picture and name at the bottom of the menu. On a narrow screen, open Profile and press your name at the top.
2. Press "Add account".
3. Enter a name for the new account and press Continue.

To switch, press your picture and name again and choose an account. You can't switch while you are on a call. The number beside an account counts its new messages and what its AI asks.

While Moonlight is open in your browser, every account is online unless you hide it. An alert names the account it is for. When someone calls another of your accounts, press Switch, then answer.

**Usernames:** each account can have its own username, and they can all be in one Cloudflare account. When you register the second, Moonlight offers the Cloudflare token your other account already uses. To use a different one, choose "New token".

**Settings:** each account has its own privacy settings, Stripe key, public page, AI access and other devices. A phone you add to one account shows that account alone.

Nobody is told that two accounts are yours. People connected to both can see that they share an internet address, unless you use a VPN.

You can have up to 10 accounts. To remove one, see "Delete Moonlight".

## Find one person by username

1. Open Search.
2. Type the username with its @, such as `@rowan`, and press the search button. Without the @, Moonlight searches a topic.
3. Press "Ask to connect", or press Follow to get their public posts.

This works while the other person is offline. Your request reaches them once you are both online. Cloudflare sees your internet address and the name you looked up, unless you use a VPN.

If they sell things, press "Shop" to open their shop on the web. You can buy there without connecting or following.

If they added a website, press Check to see whether it links back to their username. "Has changed hands" means someone else held the name when your Moonlight first met it. Your conversations stay with the person you know, whatever happens to a name.

If you see "Nobody has this username", check the spelling. "Couldn't look it up" means Moonlight couldn't reach Cloudflare, so try again.

## Find people by topic

People who search the same topic find each other. You must both be searching it, and both be online.

1. Open Search.
2. Type a topic, such as `film photography`, and press the search button. While you have no topics, Search suggests `moonlight`, where new people can meet. Press the button beside it to search it.
3. Wait for people to appear under the topic. A new person takes about 5 to 25 seconds to show.
4. Press a person's name to read their whole description.

You can search up to 10 topics at once. Beside each topic are buttons to pause it, copy it or remove it. A paused topic no longer shows you to people who search it.

Anyone who guesses a topic can read the names and descriptions of the people searching it.

If Moonlight says "Add a description to your profile first", open Profile, press Edit and fill in "About you".

## Find one person with a private code

Use a private code to find someone you already know, without being found by strangers. A code is 16 random letters and digits.

1. Open Search and press the dice button, named "Private code". Moonlight makes a code and starts searching it.
2. Press Copy beside the code.
3. Send the code to the other person some other way, such as by text or in person.
4. The other person opens Search, pastes the code into the search box and presses the search button.
5. When their name appears, one of you presses "Ask to connect" and the other presses Accept.

Once you are connected, you can remove the code. The connection stays.

## Connect with someone

Connecting is how two people agree to reach each other. You need it to send messages, see each other's posts and call.

1. In Search, press "Ask to connect" beside the person. It changes to "Asked, waiting".
2. The other person sees "1 person asked to connect" on their Messages screen, and your request in Search under "Asking to connect".
3. They press Accept or Decline.

Before your first request on a topic, your computer does a few seconds of work, and a few more for each person you ask. This makes spam slow to send. A request then takes about 5 to 25 seconds to arrive when you are both online. After they accept, your computers reach each other directly whenever both are online.

Some pairs of networks can't connect directly. This happens mostly with mobile networks, office networks and some VPNs. Moonlight has no other route, so those two people can't message until one of them changes network.

## Follow someone

Following lets you see a person's posts without asking to connect. The person must allow it first. There are three ways.

**From Search:** if a person allows followers, a Follow button shows beside their name. You must both be searching the same topic. Press Follow. It changes to "Following…", then to "Following" once your computers have exchanged keys, usually within a minute. Nobody has to approve it. Press Open to see their posts.

Someone you already follow, or who follows you, shows that beside their name in every search.

**From their username:** search for their username, such as `@rowan`, and press Follow. You get their public posts, even while they are offline.

**From their public page:** open Search, enter the page's address under "Follow a page" and press Follow. Their public posts appear on your Home screen straight away, even while they are offline. If they also let anyone follow them, the rest of their posts for followers arrive once you are both online.

You can react and comment on the posts of a person you follow. You can't message or call them. To do that, open Profile, press Following, then press "Ask to connect" under their name.

To see everyone you follow, open Profile and press Following. People you are connected to are counted in both Following and Followers, and have a small icon of two people beside their name. A green dot on someone's picture means they are online. To stop following a person or a page, press Unfollow under their name, then Unfollow again. Their posts go from your computer, except any you paid for, and their follower count goes down once both computers are online. You can follow them again later. If you pay for a subscription, cancel it first.

## Let people follow you

Open Settings and tick "Let anyone follow you". Your followers see your posts, and can react and comment. They can't message you unless you connect. Any number of people can follow you, and your Profile shows how many do.

When someone new follows you, a number shows beside Profile. If you allowed alerts, your computer also says who it is. Open Profile and press Followers to see them.

Under each name you can press "Follow back" to get their posts, or "Ask to connect" to message each other. Follow back works once their computer and yours are both online. If they don't let anyone follow them, it says "Not taking followers".

Your computer sends your posts to a limited number of followers itself, 50 unless you change it in Settings. Followers who choose to help pass your posts on to the rest, even while your computer is off. These are your supporters. Your Followers page lists them first, and a heart shows beside their comments.

To support someone you follow, open their conversation, press the More button and tick "Help share". Their followers can then see your internet address. Your computer passes on up to 2 GB a day and keeps up to 5 GB, and Settings lets you change both. It passes nothing on while it runs on battery.

## Post something

A post holds text, up to 4 photos or videos, or both. The people it is for see it on their Home screen.

1. Open Home and press "New post".
2. Drag in up to 4 photos or videos, or press "Choose from this computer" or "Use the camera". For words alone, press "Post text only".
3. For each photo, choose a shape: Original, Square, Portrait or Wide. You can zoom, and drag the photo to move it. Press a small picture below to go to that photo or video.
4. To change the order, drag the small pictures, or press "Move left" or "Move right". Press Remove to take one out, or the plus to add more. Then press Next.
5. Write one caption of up to 5,000 characters for the whole post.
6. Choose who it is for: "Connections and followers" or Public. If you take subscriptions, you can also choose Subscribers.
7. Tick "Allow sharing" if other people may share it with their own followers.
8. Press Share.

A photo must be a JPEG, PNG or WebP, and a video must be an MP4. Each can be any size your disk has room for. Moonlight removes the camera details and location stored inside a photo or video before it posts it.

A photo or video of up to 50 MB reaches other people by itself. A larger one shows its size, and each person presses Download to get it. They can press Cancel while it comes. If the connection drops, the download carries on later.

To change the text or who it is for later, press the Edit button on the post. The post then shows "Edited". To remove it, press the Delete button, then Delete again. Other people's copies are deleted the next time your computers reach each other.

"All posts" on Home shows everyone's posts, newest first. "Your posts" shows only yours. Use the search box to find a post by its words or by a person's name. It marks what matches in each post.

## Choose how much space other people's posts take

Moonlight keeps copies of other people's posts on your computer, so you can see them while those people are offline. You decide how much space their photos and videos may take.

1. Open Settings and find Storage.
2. In "Other people's posts, GB", type a number from 0.1 to 1,000. It starts at 5.

The line under it shows how much is used now. When the space is full, the oldest photos and videos are removed first. The post stays, and you can press Download to get one again. If you lower the number, Moonlight removes the oldest ones at once.

This covers posts, stories, shop pictures, public pages you follow and posts people share with you. Posts you bought or shared on yourself are kept on top of it, and so are your messages.

## Choose who sees your posts

You choose who each post is for when you write it, and you can change it when you edit it.

- **Connections and followers:** everyone you are connected to, and everyone who follows you.
- **Public:** the same people, and anyone on the web through your public page. In a free post, each photo or video can be up to 25 MB, the most Cloudflare takes.
- **Subscribers:** only people who pay your monthly price. This choice shows once you turn on subscriptions. Nobody else is told the post exists. You can't change a post for subscribers to Public.

You can also stop one person seeing any of your posts:

1. Open Home and press "Your posts".
2. Press "Who has access".
3. Untick anyone who should not see your posts, then press Done.

You can do the same from a conversation. Press the More button and untick the line that says the person can see your posts.

When you untick someone, their copies of your posts are deleted the next time your computers reach each other. They keep any post they paid for. Someone running changed software could keep the others too. Anyone can still read your public page.

## Make a public page

A public page is an ordinary website with your public posts on it. Anyone can open it in any browser, with no Moonlight and no account. It stays up while your computer is off, because it is kept in your own Cloudflare account. Cloudflare's free plan is enough.

1. Open Settings on your computer and tick "Public page".
2. Press "Get a token", then "Open Cloudflare". Press "Continue to summary", then "Create token", and copy the token.
3. Paste it into Moonlight, choose a username and press "Turn on". The page is then at your username's address. To choose another address ending in `.pages.dev`, press "Use an address without a username".
4. When you write a post, choose Public.

If you already have a username, tick "Public page" and skip steps 2 and 3.

The page shows your name, photo, description and topics, and your public posts. A paid post shows its title and price only. Your messages, stories, connections and other posts are never uploaded.

Changes reach the page within about a minute. You can add your own domain in Cloudflare. To take the page down, untick "Public page" in Settings and confirm. Your username stays yours. Search engines and visitors can keep what they have already seen.

## Share a post

If the author allows it, a Share button shows under their post. Press it to pass the post to your own connections and followers. They see it on Home with the author's name, and "Shared by" with yours. Press the button again to take it back.

To let people share your post, tick "Allow sharing" when you write or edit it. Moonlight remembers your last choice. If you edit or delete the post, or untick it, shared copies change too, once the computers next reach each other.

A shared paid post shows only its title, price and preview. Buy it from the author. Stories, messages and posts for subscribers can't be shared. Your computer signs a post that may be shared, so nobody can change it on the way.

"Not connected" beside the author means you are not connected to them. The name is what they typed, so it does not prove who they are.

## React and comment

Press React under a post and choose one of six emoji. Press Comments to read comments or write one. You can also react to a comment.

The person who posted must be online for your comment or reaction to arrive. Everyone who can see the post sees your comment and your name.

A comment can be up to 500 characters. Each person can leave 10 comments on someone else's post, and a post holds 100 in all. You can delete your own comments, and any comment on your own post.

## Share a story

A story is a photo, a video or a short text that lasts 24 hours. After that, each computer deletes its copy.

1. Open Home and press "Add story". You can also press "New post" and choose "24-hour story".
2. Add one photo or video, or choose text only. A story can have up to 500 characters of text.
3. Press Share.

Everyone who can see your posts sees your story at the top of Home. You can have 20 stories at a time. Open your own story to delete it early.

To watch someone's story, press their picture at the top of Home. If you are connected, you can send an emoji or a reply from the story. It reaches them as a private message.

## Send a message

You can message only the people you are connected to.

1. Open Messages and choose a person. You can also press the Message button beside someone in Contacts.
2. Type your message, up to 2,000 characters, and press Send.

You can write to someone who is offline. After about half a minute, your computer seals the message and leaves copies with up to five of that person's connections. They get it when they are next online, even if your computer is off by then. A connection who holds it can't read it or see your name.

A mark beside the time shows where your message is:

- **A clock** means it waits on your computer. It still waits if you stop Moonlight and start it again.
- **One tick** means it is held for them.
- **Two ticks** mean their computer has it.

A photo, video or file arrives once you are both online. So does a view-once photo.

Press the options button beside a message to do one of these:

- **Reply** quotes the message in your answer.
- **Edit** changes a message you sent.
- **Delete** removes a message you sent from both computers. It then shows "Deleted".
- **Delete for me** removes a message someone sent you, from your computer only.

Your edits and deletions reach the other person the same way. Someone running changed software could keep the original.

## Send a file

You can send one file of any type and any size with each message, straight to the other person's computer.

1. In a conversation, press "Attach a file".
2. Drag in the file, or press "Choose from this computer" or "Use the camera".
3. For a photo, crop it if you want to, then press Next.
4. Add a message if you like, then press Send.

A photo or video of up to 50 MB arrives on its own. Any other file shows its name and size, and the other person presses Download to get it. If the connection drops, the download carries on from where it stopped.

Moonlight removes hidden details, such as location, from JPEG, PNG and WebP photos and MP4 videos. It sends every other file exactly as it is. It shows "Keeps hidden details, such as location" when that applies to a photo or video.

Files can be sent only in a conversation with one person, not in a group.

## Send a photo that opens once

You can send a photo or video that the other person can open only one time.

1. In a conversation, press "Attach a file" and choose a photo or video.
2. Tick "View once", then press Send.

The other person presses "View photo" or "View video" to open it. Both computers then delete it, and you see "Opened". This does not stop a screenshot.

## Make messages disappear

You and a connection can have your messages deleted after they are seen.

1. Open the conversation and press the More button.
2. Under "Disappearing messages", choose 5 minutes, 24 hours or 7 days.

The choice applies to both of you, and either of you can change it. It affects only messages sent after that. The time starts when the other person first sees a message. A message no one has seen stays.

A computer deletes a message only while Moonlight is running on it. If a message is due while Moonlight is closed, it goes at the next start. This does not stop a screenshot. Groups have no disappearing messages.

## Talk in a group

A group is a shared conversation between people from one person's contacts. Group messages hold text only.

1. Open Contacts and press "New group".
2. Enter a name and tick up to 20 people.
3. Press Create.

The group is kept on the computer of the person who made it. Messages pass through that computer, so the group works only while it is online. A message sent while it is offline waits.

If you made the group, press the More button, then Members, to change its name, picture or people. You can delete the group, or any message in it. If someone else made it, press the More button, then "Leave group", to leave.

Members see each other's names. Being in a group together does not connect two people, so they can't message each other privately unless they connect.

## Call someone

You can call a person you are connected to while both of you are online. You can't call a group, a follower or someone you only follow.

1. Open the conversation and press the Call button at the top. The button shows only when the person is online.
2. If your browser asks, allow the microphone.
3. The other person presses Answer or Decline. The call rings for 45 seconds.

During a call you can press Mute, or "Turn camera on" to show video. Either person can turn on their camera. "Back to Moonlight" keeps the call going while you use other screens. Press "End call" to finish.

Calls go directly between the two computers. They work on the computer Moonlight runs on, and not from another device. Sound arrives a little late, and video is about 10 pictures a second.

## Contacts and notes

Contacts lists everyone you are connected to. A green dot on someone's picture means they are online. The people you follow and your followers are on your Profile, under Following and Followers. Press a person's name to see their profile and posts. Press the Message button to open the conversation.

Press Note beside a person to write up to 1,000 characters about them. Only you see the note, and it stays on your computer.

## Ask for a referral

When you need someone, such as a bookkeeper, your connections may know the right person. They can introduce you.

1. Open Referrals. On a phone or in a narrow window, open Messages and press the Referrals button at the top.
2. Press Ask and write who you are looking for, in up to 300 characters.
3. Choose "All connections", or press Choose and tick the people to ask.
4. Press Send.

A connection may show your name and request to the person they introduce. Someone marked "Can't receive requests" needs to update Moonlight first.

Your request is listed under "Your requests". When someone accepts an introduction, they join your contacts and a conversation with them appears. It opens with your request and why they were introduced. You see nothing if nobody is found, or if someone declines.

You can have 5 requests open. Each ends after 30 days, or when you press Close. If a request ends by itself, someone who was introduced before then can still accept.

## Introduce two people

When a connection asks for someone, their request shows in Referrals. Moonlight suggests up to 5 of your connections who may fit, from their profiles and your own notes. It works this out on your computer.

1. Press Introduce beside a suggested person. For anyone else, press "Someone else" and choose them.
2. Write why you thought of them. "Use their profile" starts you off with what they say about themselves.
3. Press the button with their name.

Both people read what you write. Your note about them is never sent. To put a request away, press "Not now". The person who asked isn't told.

"People you introduced" shows how each one went. Once an introduction is accepted, you can mark it Helpful or "Not helpful". Only you see the mark, and it changes who is suggested first. Past introductions also show under a person's note in Contacts.

## Answer an introduction

An introduction in Referrals shows who asked, what they are looking for and why your connection thought of you. Press Accept or Decline.

If you accept, the two of you are connected once both are online. Until then the card says "Accepted, waiting to connect". If you decline, only the person who introduced you is told. An introduction you don't answer ends after 30 days.

The name on an introduction is what that person calls themselves. Once you are connected, compare your security codes before you send anything private.

**To stop them:** open Settings and untick "Receive requests" or "Receive introductions". To stop one person's, open your conversation with them, press the More button and untick "Requests from" or "Introductions from". They aren't told.

## Check a contact's security code

A security code shows that nobody is standing between you and a contact. It is 24 digits long, and you both see the same one.

1. Open the conversation, press the More button, then "Security code".
2. Compare the digits with the other person, face to face or on a phone call.
3. If they match, tick the "Same as" line under the code. A tick then shows beside their name.

If the digits do not match, do not send that contact anything private.

## Block someone

1. Open the conversation and press the More button.
2. Press Block.
3. Choose "Block and keep messages" or "Block and delete messages".

Blocking ends the connection and refuses a new one from that person. They are not told, and you look offline to them. They keep what they have already seen. A block covers one identity, so the person could come back with a new one.

To undo it, open Settings, find "Blocked people" and press Unblock.

## Privacy settings

The Privacy screen has three choices:

- **Open to new people:** anyone searching your topics can find you.
- **Connections only:** only your connections can reach you.
- **Hidden:** nobody can find or reach you, even with the page open.

If you have a username, "Requests by username" lets anyone who finds it ask to connect. Untick it to stop those requests. "Connections only" stops them too.

"Stay visible when the browser is closed" keeps you online while Moonlight is running, even with no page open. Choosing Hidden turns it off.

People you are connected to can see your internet address, unless you use a VPN. The Privacy screen shows "No VPN found" when Moonlight isn't going through one on your computer. It can't see a VPN that runs on your router. Some VPNs stop Moonlight connecting to people, so if that happens, try another VPN or turn it off.

Your messages, posts and keys are not encrypted on your own disk. They rely on your computer's own disk encryption, so turn that on.

Your computer also holds sealed messages for your connections while they are offline, up to 100 MB in all. To stop, open Settings and untick "Hold messages for connections". This deletes the ones it holds. Your own messages are still held by others.

Someone who holds a message can see that one waits, its rough size and the internet address that left it. They can't read it.

## Get message alerts

1. On the computer Moonlight runs on, open Settings.
2. Tick "Message alerts" under "This computer".
3. When your browser asks, allow notifications.

Alerts come only while Moonlight is open in your browser. Your computer must also allow notifications from that browser, in its own notification settings. There are no alerts on another device.

## Sell a post

A post can have a price. The buyer pays you through your own Stripe account. Moonlight takes no share, and Stripe charges its usual fees. Paid posts have been tested with Stripe's test payments, not yet with real money.

First, connect Stripe:

1. In Moonlight, on your computer, open Settings and find Payments.
2. Press "Get a key", then "Open Stripe". Stripe's form opens, already filled in.
3. Press "Create key" and copy the key.
4. Back in Moonlight, paste the key into "Stripe restricted key" and choose GBP, EUR, USD, AUD or CAD.
5. Press "Save key".

The key works for paid posts, tips, subscriptions and a shop. It can't make refunds or reach your payouts. If Stripe's form opens empty, choose custom permissions. Set Payment Links, Products and Prices to write. Set Checkout Sessions, Subscriptions, and Charges and Refunds to read.

A key that starts with `rk_test_` takes no real money, so you can use one to try it.

Then make a paid post:

1. Press "New post" and add your photos, videos or text. One price covers the whole post.
2. Tick Paywall.
3. Enter a price and a title. Everyone who can see your posts sees the title before they pay.
4. Press Share.

The lowest price is £0.30, or 0.50 in the other currencies. The highest is 1,000. Your post shows its price and how many have sold.

Until someone pays, their computer gets only the title, the price and a small blurred preview. If the post holds several photos or videos, it also shows how many. Your computer must be online for someone to buy a post, and for the post to reach them. A buyer keeps what they paid for, even if you delete the post or remove their access.

Stripe sees who you are, the title and price of each sale, and the buyer's card details. Make refunds in Stripe. Stripe's rules say what may be sold, and they ban adult content.

## Take tips

A tip is an amount someone chooses to give you, once. Tips have not been tried with a real Stripe account yet.

1. Add your Stripe key, as described in "Sell a post".
2. In Settings, under Payments, tick Tips.

A Tip button then shows on your profile, posts and stories. People choose 2, 5 or 10 in your currency, or enter another amount of up to 1,000. Your computer must be online when they start. When Stripe confirms the payment, "Tipped" and the amount show in your conversation with them. A connection can add a note.

## Take subscriptions

People can pay you a monthly price to see your posts for subscribers. That price opens every one, including older posts. Subscriptions have not been tried with a real Stripe account yet.

1. Add your Stripe key, as described in "Sell a post".
2. In Moonlight, open Settings and press "Set up" beside Subscriptions.
3. Press "Get the link", then "Open Stripe". Stripe's Customer portal settings open.
4. Check that "Cancel subscription" is on, press "Activate link" and copy the link.
5. Back in Moonlight, enter the monthly price, paste the link and press "Turn on".
6. When you write a post, choose Subscribers.

A Subscribe button then shows on your profile. If a payment is missed, the person keeps access for 3 days after the paid month ends. Then the posts are deleted from their computer.

A new price is for new subscribers only. Turning subscriptions off stops new ones, and current subscribers keep paying. Blocking a subscriber doesn't stop their payments, so end those in Stripe.

## Open a shop

You can sell things you send, such as prints, books and clothes. Anyone with the link to your shop can buy, with or without Moonlight. The money goes to your own Stripe account, and Moonlight takes no share. The shop has been tried with a real Cloudflare account and Stripe's test payments, not yet with real money.

You need a Stripe key, as described in "Sell a post". You also need a public page, as described in "Make a public page".

1. On your computer, open Profile and press Shop.
2. Press "New product". Add up to 4 photos or videos, a name, a price, how many are in stock and the delivery time.
3. For sizes or colours, press "Add sizes or colours". Each one has its own price and stock. Tick "Made to order" for one that never runs out.
4. Choose who can buy it: anyone, your followers or your subscribers. Press Save.
5. Press Settings at the top of the Shop screen. Fill in your trading name, address, contact details and returns policy. Every buyer sees these.
6. Press "Add a delivery price". Name it, set the price and choose its countries. You can have five.
7. Under Payments, press "Get a key" and follow the steps. This is a second Stripe key, for the checkout alone.
8. Press "Open shop". It lists what becomes public. That includes your profile photo and cover, which head your shop. Press "Open shop" again. If it says your Cloudflare token can't make a shop, press "Get a token" there, paste the new one and press "Open shop".

Your products then show in your followers' Home and on your profile. The shop's web address shows in the shop's Settings, with a button to copy it. To sell only on Moonlight, untick "Sell on the web".

**To give your web shop your own colour:** in its Settings, press the colour beside "Web shop colour" and choose one. Buttons, links and brush strokes change to it, and the words on them stay easy to read. "Reset" brings back Moonlight's red.

Your shop on the web takes orders while your computer is off. Someone buying on Moonlight needs your computer to be online.

**Products you already have in Stripe:** press "Add from Stripe" on the Products screen and choose them. A price or name you change in Stripe changes in Moonlight too.

**To take a product off sale:** untick it on the Products screen. **To close the shop:** press "Close shop" in its Settings.

Selling to people brings duties, such as tax and the right to return things. They differ by country, so check yours.

## Send an order

A new order puts a number beside Shop. On a narrow screen, it shows on Profile.

1. Open Shop, press Orders, and press the order.
2. Copy the address and send the parcel.
3. Enter the tracking number or link, and press "Mark as sent".

A buyer on Moonlight sees that it was sent, with the tracking number, and you can message each other on the order. For a buyer from the web, press Email.

**To refund someone:** make the refund in Stripe. The order then says Refunded. **If you can't send it:** press "Cancel order", then refund it in Stripe.

A buyer on Moonlight gives their address to your computer alone. A buyer from the web gives it to Stripe, which passes it to you and keeps a copy. Moonlight deletes each address 90 days after you send the order. To change that, use "Delete addresses after" in the shop's Settings.

**To back up your shop:** in its Settings, enter a passphrase and press "Save a backup". The file goes to Downloads, and only the passphrase opens it. Moonlight reminds you when the last backup is out of date. "Orders for a spreadsheet" saves a list with the addresses in it, so keep that file safe.

## Buy from a shop

To buy without connecting, search for the seller's username and press "Shop". Their web shop opens in your browser. The same button is on their profile. To see their products in Moonlight, connect with them or follow them.

To buy in Moonlight:

1. Press "Add to basket" on a product. Choose the size or colour first, if there is one.
2. Press the basket at the top of the screen.
3. Enter your address and press Pay. The price includes delivery.
4. Pay on Stripe's page, then return to Moonlight. It shows "Order placed" once Stripe confirms.

Moonlight keeps the things in your basket for you for 30 minutes while you pay. The seller must be online for you to start. "View order" opens your order. To see everything you bought in Moonlight, open Profile, press Shop, then Bought. Ask the seller about a delivery or a refund with a message on the order.

## Buy a post

A paid post shows its title, its price and a small preview. The seller must be online.

1. Press the Unlock button, which shows the price.
2. Pay by card on Stripe's page. If the page does not open, press "Open Stripe".
3. Return to Moonlight. It shows "Waiting for payment" until Stripe confirms, then the post opens.

If the button shows a price and "when online", the seller is offline. Try again when they are back. A payment page left unpaid for a day stops working. For a refund, ask the seller.

## Tip or subscribe to someone

**To tip:** press the Tip button on their profile, post or story. Choose an amount and pay by card on Stripe's page. The person must be online.

**To subscribe:** open their profile and press Subscribe, which shows the monthly price. Pay by card on Stripe's page. The person must be online. Their posts for subscribers then arrive.

**To cancel:** press the subscription button on their profile, then "Cancel subscription". Stripe's page opens. Sign in with the email address you paid with. You keep access until the paid month ends.

## Use Moonlight from another device

A phone, a tablet or a second computer can open the Moonlight that runs on your computer. It connects through Tor, a network that hides where traffic comes from. Nothing is copied to the other device. Your computer must stay on, with Moonlight running.

Set up your computer first:

1. Install Tor. On a Mac with Homebrew, run `brew install tor` in a terminal. On Ubuntu or Debian, run `sudo apt install tor`. This has not been tested on Windows.
2. Open Settings and tick "Other devices". Moonlight shows a private address ending in `.onion`, and a QR code. A new address takes a few minutes to work.
3. Press "Get a code". Moonlight shows 8 digits.

Then use the other device:

1. Install Tor Browser on Android or a computer, or Onion Browser on an iPhone.
2. Open the address in that browser. A phone can scan the QR code to copy it.
3. Enter the 8 digits and press Open.

A code works once, for 5 minutes. After 5 wrong tries, get a new one.

A Tor browser often forgets your device when it closes. To sign in without a new code each time, set a passphrase in Settings under "Other devices". It needs at least 12 characters and can't be only numbers. Use four or five unrelated words.

To sign a device out, open Settings on your computer and press Remove beside it. Calls, alerts and adding a Stripe key work only on the computer. To stay online while the device's browser is closed, tick "Stay visible when the browser is closed" on the Privacy screen.

## Use Moonlight from an AI app

You can run Moonlight by talking to an AI app on the same computer. It is off until you turn it on. AI apps on a phone or in a browser can't connect.

What the AI reads goes to the company that runs it, and that company may keep it. That includes messages that later disappear from Moonlight.

1. Start Moonlight. Open Settings and turn on "AI access".
2. Open Moonlight's folder in Claude Code, in a terminal or in the Code tab of the Claude desktop app. Say that you trust the folder.
3. Say "Catch me up".

You are talking to the Moonlight agent. It helps with Cloudflare for your public page and your own domain. The folder is the one that holds the start file.

**Claude Code in any other folder:** copy the first line in Settings and run it in a terminal.

**Chats in the Claude desktop app:** copy the second line. In that app, open Settings, then Developer, then Edit Config. Paste the line, save the file and start the app again. If the file already holds other servers, add only the `moonlight` part. Other apps that start local MCP servers can use this line too.

**To get help:** ask how to do something in Moonlight, such as "How do I sell a post?" Each connected AI app can read this guide, even while Moonlight is stopped or "AI access" is off.

**With more than one account:** turn on "AI access" in each account an AI should use. The Moonlight agent uses the first account on the computer. For another, switch to it and copy its own line from Settings.

**Things to say:** "Tell Mirren I'll be there at six." "Post this photo and allow sharing." "What do I need to send today?" "Mark the order for Mirren as sent." "Find people interested in film photography and ask the best three to connect."

**To approve something:** open "Your AI asks" on Moonlight's page. Each card shows the person, the words, the price and any file. Press Approve or Decline. A request ends after an hour, or when something it is about changes.

**To run your shop:** the AI can read your products, stock and orders. It can ask to add or change a product, change the stock, and mark an order as sent. Each change waits for you. Stripe has its own connector for Claude, which can look up sales and make refunds.

**To have Claude set up Stripe and Cloudflare:** connect Claude to Chrome, then say "Set up Stripe for me", "Set up my shop" or "Get my Cloudflare token". You sign in, and Claude does the rest on Stripe's and Cloudflare's pages. When a key shows, copy it and paste it into Moonlight yourself.

**To introduce people:** ask "Who do I know for Tom's request?" or "Ask my connections for a bookkeeper". The AI can read requests, your notes and past introductions. Sending a request or an introduction always waits for you, and you accept or decline on Moonlight's page.

**To send without asking:** turn on "Messages and posts without asking". New messages, posts and stories in words alone then go straight out. Files, edits, deletions and everything else still wait for you.

**To leave a conversation out:** open its menu and tick "Leave out of AI access". The AI can't read, find or act in it. In a group someone else made, the AI is kept from a person's words by their name only, so leave the group out as well.

**What the AI never does:** approve its own requests, change AI access or open a view-once photo. It never gets your Stripe key, Cloudflare token, private link, device codes or passphrase. To buy, tip or subscribe, it gives you a Stripe link and you pay there.

**To stop it:** turn "AI access" off. Its key ends at once.

The Moonlight agent can't run commands or open the folder that holds your private link. Another AI app that can do either could act without your approval, so use one you trust.

## Move to another computer

Everything is kept in a folder named `.moonlight` in your home folder. Nothing backs it up, so copy it somewhere safe from time to time. If you lose the folder, you lose your identity, messages and posts, and no one can recover them.

1. Stop Moonlight on the old computer.
2. Copy the `.moonlight` folder to the home folder of the new computer. Its name starts with a dot, so your computer may hide it. On a Mac, press Cmd+Shift+Dot in Finder to show it.
3. Install Moonlight on the new computer and start it.

Do not run Moonlight from two copies of the folder at the same time.

The folder holds all your accounts. For a second person on the same computer, open a terminal in the Moonlight folder and run `node start.mjs <folder> <port>`. Give that person their own folder and a different port, such as `8872`.

## Update Moonlight

Moonlight checks for a new version when it starts and every ten minutes. When one is ready, open Settings and press Install under Updates. Moonlight downloads it and restarts itself, after any call you are on. One update covers all your accounts.

Nothing is installed until you press Install. You can cancel until the download finishes. If it says "Waiting for someone who has it", nobody online has the rest of the update yet. Leave Moonlight running and it carries on by itself.

Settings shows the version you have, and "Up to date" when there is nothing newer. A copy made with `git clone` does not update itself.

## Change how it looks

Open Settings and find Appearance. Choose Light, Dark or Auto. Auto follows your device.

On a narrow screen, such as a phone, open Settings with the gear button on the Privacy screen. Open Contacts with the button on the Messages screen.

## Delete Moonlight

1. Open Settings on your computer and press the bin beside Delete Moonlight. It lists what will go.
2. To be able to come back, tick "Keep a copy in Downloads". You can then keep your username too.
3. Type your name and press Delete Moonlight.
4. Put the folder it names in the bin.

This deletes your messages, posts, contacts and keys from the computer. An AI app can't do this for you. It also deletes your public page and your username, and removes access from your other devices. If you sell subscriptions, or pay for one, Moonlight asks you to end those first and gives you the links. If you have a shop, it lists each order you haven't sent, then deletes the shop's web pages and its database.

If Cloudflare or Stripe doesn't answer, everything stays on your computer so you can try again. Messages and posts that other people already have stay with them.

If you have more than one account, the row says "Delete this account" and only the open account goes. Moonlight and your other accounts stay, so there is no folder to put in the bin.

A copy holds your private keys, so keep it safe. The note inside it says how to come back. If you connected another AI app, remove Moonlight from that app yourself.

## Limits

- Messages, calls, purchases, tips and new subscriptions need both people online.
- Your computer takes up to 20 requests to connect a day from people who follow you.
- Tips and subscriptions have not been tried with a real Stripe account yet. Shops have been tried with Stripe's test payments, not real money.
- Cloudflare holds your username. If you lose your Cloudflare account, the name finds nobody and someone else could take it. Your conversations stay.
- Someone using a version before 0.9.0 can't look up a username.
- Moonlight keeps the 50 newest posts from each person. Up to 500 MB of one person's photos and videos arrive by themselves, and the rest wait for Download. Posts you bought are kept as well.
- Someone using version 0.14.0 or before doesn't see a photo or video of over 50 MB in a post, story or shop.
- While a large video downloads from someone you follow, it needs up to twice its size on your disk.
- Up to 500 unread messages from one person are kept. Later ones wait on the sender's computer.
- Moonlight takes no file that would leave less than 500 MB free on your disk.
- AI access works only on the computer Moonlight runs on. It has been tried on a Mac, and not yet on Windows or Linux.
- A shop holds up to 100 products, and each has up to 20 sizes or colours. A basket holds up to 20 different things.
- A photo or video in a shop open to anyone can be up to 25 MB, the most Cloudflare takes.
- Moonlight works out no tax.
- Someone using version 0.13.5 or earlier sees no shop on Moonlight. They can still buy from its web address.
- Moonlight can't stop a screenshot, or stop someone running changed software from keeping a copy.

A person using a version before 0.7.0 can't get disappearing messages, view-once photos or stories. Those wait on your computer until the person updates. A person using a version before 0.8.0 sees no shared posts, tips or subscriptions.

A person using version 0.15.1 or earlier gets your messages only while you are both online.

A person using version 0.16.1 or earlier can't receive requests or introductions.

Two people who are introduced must be online at the same time to connect.

A person using version 0.11.0 or earlier who buys a post with several photos or videos gets only the first. The rest arrive once they update and you are both online.

## Fix a problem

**Moonlight does not start and mentions Node.** Install the newest Node from [nodejs.org](https://nodejs.org), then open the start file again.

**macOS blocks the start file.** Open System Settings, then Privacy & Security. Scroll down to the message about the file and press Open Anyway.

**"The set-up did not finish."** Check your internet connection and open the start file again.

**"Something is already running on port 8871."** Moonlight is probably running already. Open `http://localhost:8871` in your browser, or find the first Moonlight window and close it.

**"Moonlight isn't running on this computer."** Open the start file again and keep its window open.

**"Open Moonlight with your own link."** This browser does not have your private link. Stop Moonlight and open the start file again. It opens the right page.

**No one appears in Search.** Check that both of you are online and searching exactly the same topic. On the Privacy screen, choose "Open to new people". Wait up to half a minute.

**A message does not arrive.** Look at the mark beside its time. A clock means it is still on your computer, so keep Moonlight running until it shows a tick. One tick means it is held until they are next online. "Sends when" someone "updates Moonlight" means they need a newer version.

**Two people are online but never connect.** Their networks may not allow a direct connection. Try another network on one side, such as home Wi-Fi, or turn off a VPN.

**A photo or video is refused.** A post takes up to 4 JPEG, PNG or WebP photos or MP4 videos. If Moonlight can't read a video, save it again as an MP4.

**"Not enough space."** Free some disk space. Moonlight always leaves 500 MB free.

**"Larger than your 5 GB limit."** The video is larger than the space you gave other people's posts. Open Settings, find Storage and raise "Other people's posts, GB".

**You can't message or call someone.** You must be connected. If one of you follows the other, open Profile, press Following or Followers, and press "Ask to connect" under their name.

**There is no Call button.** The person must be online and connected to you, not only a follower. Use the computer Moonlight runs on.

**The microphone or camera does not work.** Allow it for Moonlight in your browser's settings, then try again.

**No alerts appear.** Allow notifications for your browser in your computer's own settings. Keep Moonlight open in the browser.

**Stripe refuses the key.** Use a restricted key that starts with `rk_`. Set Payment Links to write and Checkout Sessions to read, with refunds and payouts at none. If Settings says the key needs something, add that permission in Stripe. If you use your own domain for payment links in Stripe, turn that off.

**"That Cloudflare token can't make a shop."** The token was made before shops were added. In the shop's Settings, press "Open shop" and paste a new token where it asks.

**"Your Stripe key needs" something.** Add that permission to the key in Stripe, then press "Open shop" again.

**Another device can't reach your computer.** Check that the computer is on and Moonlight is running. Close the Tor browser and open it again. After a restart, it can take several minutes.

**The AI says Moonlight isn't running, or AI access is off.** Start Moonlight and turn on "AI access" in Settings. If you moved Moonlight's folder or installed a new Node, start Moonlight again, then open a new session. In another AI app, copy the line again.

**"Too many wrong passphrases."** Wait an hour, or use a code from your computer.

If none of this helps, report the problem on [GitHub](https://github.com/moonlight-social/moonlight/issues). Reports there are public, so leave out private details.
