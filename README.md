# Moonlight

Moonlight is a messaging app and a place for your own posts, both kept on your own computer. People find each other by topic or username and connect directly over [Holepunch](https://docs.pears.com), with no directory and no server run by the publisher. This is an early version, and its limits are listed below. Anyone who searches one of your topics sees your name and description. Write there only what a stranger may read.

## Run it

Moonlight runs on a Mac, on Linux and on Windows.

1. Install Node 26 or later from [nodejs.org](https://nodejs.org).
2. Get the folder. On GitHub choose Code, then Download ZIP, and unzip it.
3. On a Mac, right-click `Start Moonlight.command` and choose Open. On Windows, double-click `Start Moonlight.bat`. On Linux, run `sh "Start Moonlight.command"` in a terminal.

The first start downloads the libraries Moonlight uses. Then Moonlight opens in your browser. From a terminal, `npm ci --ignore-scripts` and then `npm start` do the same, and print the private link to open.

Keep the window that opened while you use Moonlight. Closing it, or pressing Ctrl+C there, stops Moonlight.

Your name, messages, posts and keys stay in the folder `.moonlight` in your home folder. Nothing backs it up. To move to another computer, stop Moonlight, copy that folder to the new computer's home folder and start Moonlight there. Never run two copies of one folder at once. For a second person on the same computer, run `node start.mjs <folder> <port>`.

One person can keep up to 10 accounts in one Moonlight. Press your name at the bottom of the menu to switch or to add one. The first account's files are in `.moonlight` itself, and each other account has a folder of its own in `.moonlight/accounts`. Each has its own keys, contacts, posts, username, Stripe key, AI access and other devices. All of them are online while Moonlight is open on any one, unless hidden. Several usernames can be in one Cloudflare account. People connected to two of your accounts can see that both have the same internet address, unless you use a VPN.

`npm test` drives made-up people over Holepunch's live network, in about ten minutes. The tests that open the page use Chrome or Chromium without showing a window, and fail where neither is installed.

## Set it up with Claude

If you use Claude Code in the Claude desktop app, it can do the steps above. Download the zip, drop it into a new session and send:

> Install and start Moonlight

The rest of this section is for Claude.

1. Unzip the folder somewhere the person will keep it, such as their home folder, and say where. If a Moonlight folder is already there, ask before replacing it. The folder `.moonlight` holds the person's own messages and keys: never move, change or open it.
2. Run `node -v`. If Node is missing or older than 26, say so and ask before installing the newest version from [nodejs.org](https://nodejs.org).
3. In the folder, run `npm ci --ignore-scripts`.
4. Start Moonlight in a window of its own, so it keeps running when this session ends. Moonlight checks this itself: started from inside a session, it opens its own window, or says that it couldn't and stops. On a Mac, run `open "Start Moonlight.command"`. On Windows, run `start "" "Start Moonlight.bat"` in Command Prompt. On Linux, open a terminal window that runs `sh "Start Moonlight.command"`. Then check that `http://127.0.0.1:8871` answers. If another copy already holds that port, Moonlight is running already: say so, and don't stop it.
5. Moonlight opens in the person's browser by itself. Ask whether they see it. If the browser shows "Access to the file was denied" or nothing, ask them to open the link printed in Moonlight's window. The link is private: it opens their whole Moonlight. Don't repeat it, save it or send it anywhere.
6. Tell the person what comes next. The window must stay open while they use Moonlight, and the same start file opens it again. They can open this folder in Claude Code to run Moonlight by talking to it. That needs "AI access" turned on in Moonlight's Settings, and it is off until they do.

## Use it from another device

A phone, a tablet or a second computer opens the same page through [Tor](https://www.torproject.org), at a private `.onion` address made on your computer. Nothing is copied to that device: it shows the Moonlight that runs on your computer. It needs no account, no domain and no change to your router. The traffic is encrypted all the way between the device and your computer. It has been tried from a phone.

1. Install Tor on your computer: `brew install tor` on a Mac, or `sudo apt install tor` on Ubuntu or Debian. Settings shows the command while Tor is missing. Moonlight starts and stops Tor itself. This is not tested with Moonlight running on Windows.
2. Install a Tor browser on the device: Tor Browser on Android or on a computer, or Onion Browser on iPhone.
3. In Settings on your computer, turn on "Other devices" and press "Get a code".
4. Open the address Settings shows in the Tor browser on the device, and enter the code. A phone can scan the QR code to copy the address.

A code works once, for 5 minutes, and stops after 5 wrong tries. Tor browsers often forget a device when they close, so you can also set a passphrase. A device stays signed in until you remove it, or until its browser forgets. After 10 wrong passphrases in an hour, no more are taken until the hour passes. A code or passphrase is taken only at the `.onion` address, never at the computer's own address. You can remove a device on the computer's page.

The computer must stay on, with Moonlight running. If it restarts while a device's page is open, the device can take several minutes to find it again. Closing the Tor browser and opening it again is usually quicker. A new address can also take a few minutes to work the first time.

A device counts as an open page only while its browser is showing it, so tick "Stay visible when the browser is closed" on the Privacy screen to stay online. There are no alerts on another device. Anyone who can read the `tor` folder inside your Moonlight folder can take over your address, so keep it to yourself. Your internet provider can see that you use Tor, but not what for.

## Use it from an AI app

You can run Moonlight by talking to an AI app on the same computer. Say "Catch me up", "Tell Mirren I'll be there at six" or "Find people interested in film photography". It works with an app that starts local MCP servers, such as Claude Code or the Claude desktop app. MCP is the standard way an AI app connects to other programs. AI apps on a phone or in a browser can't connect.

### The Moonlight agent

Open Moonlight's folder in Claude Code, in a terminal or in the Code tab of the Claude desktop app, and say that you trust it. You are then talking to the Moonlight agent, already connected, with nothing to paste. Turn on "AI access" in Settings first. While it is off, the agent says so and can read nothing.

The agent answers questions from the user guide. It also has all 25 of Cloudflare's own skills, for help with your public page, your domain and its DNS records. You still type the Cloudflare token into Moonlight's page yourself. The agent can't run commands, change files or open Moonlight's data folder.

Moonlight writes the agent's files into its folder each time it starts: `.mcp.json` and the folder `.claude`. They hold no key. Anything you add there stays, including through an update. A copy run from a git checkout doesn't write them, so people who change the code get an ordinary session. If two people run Moonlight from one folder, the agent belongs to whoever started it first.

### Other AI apps

1. In Settings, turn on "AI access".
2. For Claude Code in any other folder, copy the first line and run it in a terminal. For the Claude desktop app, open Settings, then Developer, then Edit Config. Paste the second line into that file, save it and start the app again. If the file already holds other servers, add only the `moonlight` part beside them.
3. Ask the app to catch you up. Moonlight must be running.

Each connected app can also read the user guide, so you can ask it how to do anything in Moonlight. That works even while Moonlight is stopped or "AI access" is off.

### What it reads and does

What the AI reads goes to the company that runs it, and may be kept there. That includes messages that later disappear from Moonlight. In Settings, or in a conversation's menu, you can leave a conversation out. The AI then can't read it, find it or act in it. What that person writes in a shared group or in comments on your posts is left out too. In a group someone else made, Moonlight knows the other members only by name. If one of them changes their name, the AI can read what they write there, so leave that group out as well.

Anything that sends, publishes, changes or deletes waits on Moonlight's own page. A card shows the person, the words, the audience, the price, and the file's name, folder and picture. Press Approve and Moonlight does what the card shows, once. A request ends after an hour, when you turn AI access off, when Moonlight stops, or when something it is about changes. "Messages and posts without asking" lets new messages, posts and stories in words alone go straight out. Everything else still waits, and so does every file.

The AI can look up a username, and message someone by theirs once you are connected. It shows a username only when the page at that address proves who holds it. Registering a username, giving one up and turning your public page on or off wait for you like the rest. You add the Cloudflare token yourself, on Moonlight's page.

The AI can read your shop's products, stock and orders. It gets a delivery address only when it opens one order. It can ask to add or change a product, change stock, put a product on sale and mark an order as sent. Each one waits for you.

The AI can read your referrals: requests from your connections, who may fit, your own notes on those people, and how past introductions went. It can ask to send a request of yours or to introduce two people, and both always wait for you. You accept, decline and close on Moonlight's page yourself. A person left out of AI access is left out of all of this too.

The AI can't approve its own requests, change AI access or delete Moonlight. It never gets your Stripe key, Cloudflare token, private link, device codes, passphrase or its own key. It can't open a view-once photo. To buy, tip or subscribe, it gives you a Stripe link and you pay on Stripe's page.

If you move the Moonlight folder or install Node somewhere else, copy the line again.

## How it works

1. Each person's site runs on their own computer. It opens only on that computer, with their private link, and on devices they have added.
2. The site is online only while the page is open, or while "Stay visible when the browser is closed" is ticked. While you are Hidden it is offline even with the page open, and choosing Hidden unticks that box. Otherwise it leaves the network, and nothing can reach it.
3. A person's profile holds their name, photo, background picture, title, description and topics. A person searches up to 10 topics at once, each on its own, and can pause or remove any of them. While online and searching, the site leaves an encrypted record on Holepunch's network for each topic, on about 20 computers near it. The record holds the person's name and description. Anyone who searches the same topic can find and read it. It is signed with a throwaway key, a new one for each topic, so nobody else can change it. It carries no photo or address. It also holds a mark that only people who already know the person can recognise. Search uses it to show someone they are connected to, follow or are followed by as that person, not as a stranger. Search can also make a private code of 16 random letters and digits, to give to someone another way. Only people who enter that code find each other under it.
4. A request to connect is another sealed note, under a key only the two people can work out. Strangers' computers never reach each other directly. The two learn each other's lasting key only after both accept, and each proves the key is theirs. For each topic, a computer does a calculation of about 4 seconds once a day, and another for each person it asks to connect with. Search lists people whose computers did the first one above the rest, and requests backed by both above other requests. Each topic takes up to 20 new requests a day, at most 5 of them without the calculations. The rest wait on Holepunch's network and are read on a later day if the sender is still there.
5. Once two people are connected, their computers reach each other directly, whenever both are online. Only the two of them can work out the key they reach each other on, and a caller with any other key is refused. Two computers on one home network, or two copies on one computer, reach each other at their local address. HyperDHT checks that address once, within half a second, and keeps a failure for as long as it runs. Moonlight has it check again at each call. The computer waiting to be called tells the network where it is, and HyperDHT repeats that about every five minutes. A first try on a poor connection can reach the wrong computers, so Moonlight repeats it every 30 seconds until the two connect.
6. Messages go over that direct link, each with text, one file of any type and size, or both. A photo or video of up to 50 MB arrives by itself. Any other file shows its name and size, and comes only when the other person presses Download. The browser then saves it, and Moonlight keeps a copy until the message is deleted. If the connection drops, the file carries on from where it stopped. The clean-up below applies to a JPEG, PNG or WebP photo and to an MP4 video. Every other file is sent exactly as it is, with any details stored inside it, and the page says so for a photo or video. The same direct link carries each person's name, title, description, photo, background picture and posts. A post holds text and one photo or video of up to 50 MB. Before a photo is posted, Moonlight draws it again, which leaves out the camera details and location stored inside it. In an MP4 video it keeps the picture and sound tracks and the tables a player needs. It blanks every other part, the recording times and any bytes no track uses, such as a drone's location track or a dashcam's log. It refuses an MP4 it can't read in full, or one that repeats a part it should hold once. It doesn't rewrite the picture and sound themselves, so an encoder's name written inside them stays. It takes a WebM video only from its own camera. A person's connections and followers can see them, until that person takes their access away. Each of those people's computers keeps the photo, and shows it beside the person's name.
7. Each of those people's computers keeps a copy of the owner's posts, so their Home screen shows them while the owner is offline. When the owner deletes a post, a connection's copy is deleted the next time the two computers reach each other. A follower's copy goes once the change reaches them through the feed. When the owner unticks a connection, that person's copies go too. A post they paid for stays. A person running changed software could keep theirs.
8. A person who may see a post can react to it with one of six emoji, comment on it, and react to a comment. Each goes to the computer of the person who posted, so that person must be online. Everyone who may see the post then sees it, with the commenter's name and nobody's key. The person who posted can delete any comment on it. A post holds up to 100 comments, 10 from each other person.
9. A group is kept on the computer of the person who made it, from their own connections. A member who stops being one leaves the group. Each member sends to that computer, which passes the message on to the others, so a group works only while it is online. A message sent while it is offline waits on the sender's computer, and one for an offline member waits on the group's. Members see each other's names and never each other's keys. A group message holds text only. A member can leave, and the person who made the group can change its members or delete it. That person can also give the group a picture, and each member's computer keeps a copy of it.
10. Two connected people can call each other from a conversation. A call carries sound, and video once either person turns their camera on. It goes over the same direct link, and no other computer carries it. Someone who only follows a person can't call them. A call is made on the computer Moonlight runs on, not from another device.
11. Contacts lists everyone a person is connected to, and opens each one's posts. Profile shows how many people they follow and how many follow them, and each number opens its list. Followers lists supporters first, then the 50 newest followers, and searches the rest by name. A number beside Profile counts new followers until that list is opened. From it a person can follow a follower back, or ask to connect. Two people can follow each other. Unfollow deletes that person's posts from the follower's computer, except any they paid for. It tells the other computer the next time the two reach each other, and the other computer then stops counting them. A note written on a contact stays on the writer's computer.
12. A sender can edit or delete a message, and anyone can reply to one. The change goes to the other computer, or waits for it as a message does. A deleted message shows "Deleted" on both sides, and its photo or video is removed from both computers. Deleting a message someone else sent you removes only your own copy. The person who made a group can delete any message in it. Someone running changed software could keep the original.
13. Two connected people can have their messages disappear. Either one picks 5 minutes, 24 hours or 7 days in the conversation's menu, and it applies to both. Each message sent after that is deleted from both computers that long after the other person first sees it. A message no one has seen stays. Groups have no such timer.
14. A photo or video can be sent to be viewed once. It opens a single time, and both computers then delete it, with its words. The sender sees "Opened".
15. A story is a photo, a video or a short text that lasts 24 hours. Everyone who may see the person's posts gets it at the top of Home. Each computer deletes its copy when the 24 hours end, even while offline. A connection can reply to a story, and the reply arrives as a message. A person can have 20 stories at a time.
16. The owner of a post can edit its text, and a paid post's title. Each copy then changes and shows "Edited". Someone who bought the post keeps the version they paid for.
17. Each connection has a security code of 24 digits, shown in the conversation's menu. It is worked out from the two people's lasting keys, so both see the same one. The two compare it face to face or on a phone call. If it matches, each is connected to the other, with nobody standing in between. Ticking "Same as" under the code marks that contact as checked, and a tick shows beside their name.
18. Any number of people can follow one person. A follower's computer visits the creator's briefly, hands over what waits, takes what is new, and leaves. It visits about every 30 seconds, and less often once there are more than 300 followers. At most 100 visits happen at once, and up to 400 more wait their turn. The creator's computer repeats where it is on the network every 30 seconds, so a poor first try does not hide it for long. It does so even while followers visit, because a follower who has visited before remembers the way and a new one has to look it up.
19. A follower gets posts and stories from an encrypted feed. It holds the creator's 50 newest posts and current stories, with their files. The creator's computer signs the feed, so a follower's computer refuses a piece that anyone has changed. It gives the feed's key to a follower only after checking who they are.
20. The creator's computer sends the feed to a limited number of followers, 50 unless Settings says otherwise. Places go first to supporters, then in turns to followers who still need something. Supporters pass the feed on to everyone else, including while the creator's computer is off.
21. A supporter is a follower who ticked "Help share" in the creator's conversation menu. It is off until they tick it. The creator's Followers page lists supporters by how much of the last 14 days they were online. Next comes how much of the feed they hold. Time online is measured against the creator's own. Before counting a supporter, the creator's computer asks theirs for one piece of the feed picked at random. A heart shows beside a supporter's name on their comments, and the creator's profile shows how many there are.
22. A supporter passes on up to 2 GB a day and keeps up to 5 GB, for all the creators they help. Both can be changed in Settings. Their computer passes nothing on while it runs on battery or Moonlight is Hidden.
23. A paid post's text and files are sealed with a key of their own inside the feed. Supporters carry them without being able to open them. A buyer's computer gets that key once Stripe says the post is paid.
24. Posts for subscribers go in a second feed with its own key. Only a follower whose subscription is paid gets that key. A connection who subscribes gets the posts over their direct link. When a subscription ends, a new feed with a new key starts.
25. Taking a follower's access away starts a new feed with a new key. They keep the posts that already arrived, and get none after.
26. Blocking someone ends the connection and refuses any new one. To them, the person who blocked them looks offline, and they aren't told. They can be unblocked.
27. A person can register a username, such as `@rowan`. It is a free Cloudflare Pages address in their own Cloudflare account, `moonlight-rowan.pages.dev`. The first person to register a name holds it. The section "Username" below says how.
28. A person can have a public page, an ordinary website that anyone opens in any browser with a link. It is off until they turn it on. It shows their name, photo, description, the topics they are searching, and each post they marked Public. A post is for connections and followers unless they choose Public. The section below says how the page is made.
29. Someone with Moonlight can follow a public page by its address alone. The public posts then show in their Home, whether or not the creator is online. "Follow from the page" below says how.
30. The author of a post can tick "Allow sharing" when writing or editing it. It is off at first, and the page then keeps the last choice. Only a post that allows it shows a Share button. Stories, messages and posts for subscribers never do.
31. Pressing Share passes the post to the sharer's own connections and followers. They see it in Home with the author's name and "Shared by" the sharer. Pressing it again takes it back. A post that several people share shows once, and not at all beside the original. Someone who receives a shared post can share it on, up to eight people away from the author. When one person in that line takes it back, it goes from everyone who got it through them.
32. The sharer's computer keeps a copy of a shared post and its file, so readers get it while the author is offline. Supporters of the sharer carry it to the sharer's followers.
33. The author's computer signs the text, files, name, date and price of a post that may be shared. A reader's computer refuses a copy in which any of these has changed, and an older version of one it has already seen. When the author edits or deletes the post, or unticks "Allow sharing", the sharer's computer hears of it the next time it reaches the author's. It then passes the change on to the readers.
34. A shared post by someone the reader isn't connected to says "Not connected". The signature proves that every post under that key came from one author, and that no one changed them. It doesn't prove who the author is: the name is whatever they typed. For a contact, the page shows a shared post as theirs only when it is signed with the key that contact proved is their own.
35. A shared paid post shows only its title, price and preview, even when the sharer bought it. It can't be bought from the share. Reactions and comments stay with the original post, so a shared one shows none.
36. Blocking a contact also hides their posts when other people share them. The author of a shared post can be blocked from the post without being a contact.
37. The AI app starts a small script, `src/ai-mcp.mjs`, which passes each request to the running Moonlight. The script reads a key from the file `ai.json` in Moonlight's folder. Moonlight makes a new key each time it starts and each time AI access is turned on. That key opens the AI's requests and nothing else. It is refused at the `.onion` address and from any web page.
38. A message to someone offline is held for them by other people. Each person's computer picks up to five of its own connections, those online most over the last 14 days, and looks again each day. It gives every other connection a list of them, with a random ticket for each. When the recipient has been out of reach for 30 seconds, the sender's computer seals the message and leaves copies with those holders. It tries again every 10 minutes until two of them have it. A holder refuses a message without a ticket still in force, and blocking someone ends theirs.
39. Each held message is sealed to a key used once. Connected computers hand each other 100 such keys, and send new ones as they are used. The recipient's computer deletes a key once it has opened the message. A copy taken from a holder can't be opened later with the keys left there. The sealed message is padded to a multiple of 8 KB and carries no sender's name. The recipient's computer sends a receipt back the same way, and drops a second copy of a message it already has. Edits and deletions are held too. "Hold messages for connections" in Settings is ticked at first, and unticking it deletes what the computer holds for others.
40. Ana's computer suggests whom to introduce by comparing the words of a request with each connection's profile and with Ana's own notes. It does this itself, and sends the notes nowhere. It reads a connection's profile about once an hour while they are connected, and only if they let Ana see their posts.
41. When Priya accepts an introduction to Tom, Ana's computer makes a random code and sends it to both. Their computers use it to find each other, as two people do on a topic, and each proves its lasting key before they connect. The code isn't a topic, shows on no profile and is deleted once they are connected or the introduction ends.

Settings has a light and a dark appearance. Auto follows the device.

## Username

A username leads to one person. Someone who enters `@rowan` in Search sees the person who holds that name and nobody else. A word without the @ searches a topic instead. To register one:

1. On your computer, press "Register username" in Settings or Profile.
2. Choose a name. Use 2 to 30 letters a to z, numbers and single dashes. Names that would mislead, such as `admin` and `support`, are refused.
3. Press "Get a token", which lists the steps, then "Open Cloudflare". It opens with a form already filled in, for a token that can edit Cloudflare Pages and D1 databases, and read your account's name. Create the token and copy it.
4. Paste it into Moonlight and press Register. If someone else holds the name, Moonlight says "Taken" and deletes what it began.

Moonlight then puts a small page at `moonlight-<name>.pages.dev`. It shows the username, and your name, photo and description unless you untick that. Your public page uses the same address when you turn it on. A public page you already had keeps its own address, and its followers keep reading it there.

The page carries the signed file described under "Follow from the page". A computer that looks up a username reads that one address and checks the signature. A page that is unsigned, changed, copied from another address or sent on elsewhere counts as nobody. The lookup works while you are offline.

From the result, someone can follow your public posts, or ask to connect. A request by username needs the same calculation as one from a topic and has the same limits. "Requests by username" on the Privacy screen turns them off, and so does choosing "Connections only". The name stays yours.

"Change" registers another name. The old one still finds you and is kept until you press "Give up", which deletes its page. Someone else can then take it. You can keep one old name, so give it up before you change again.

Each copy of Moonlight remembers who held a username when it first looked it up or connected to them. If someone else holds it later, Search says that it has changed hands and who had it before. Conversations and follows stay with the person, whatever happens to the name.

"Copy username" and "Copy link" are for your profiles elsewhere. You can also add your own website under Username. Put a link to your username's page on the site's home page. When someone presses Check, their computer opens that home page and says whether the two name each other. It reads only `https` sites on the public internet and follows no redirect to another site.

## Referrals

A person can ask their connections whether they know someone, and a connection can introduce two people who both want it. Here Tom asks, Ana introduces, and Priya is introduced.

1. Tom opens Referrals, presses Ask and writes who he is looking for, in up to 300 characters. He sends it to all his connections or to the ones he ticks. He can have 5 requests open, and each ends after 30 days. Priya can still accept an introduction Ana made before then.
2. Ana sees the request with up to 5 people it may fit, each with what they say about themselves and her own note about them. She presses Introduce and writes why. Tom and Priya will both read her reason, and Moonlight never puts her note in it.
3. Priya sees Tom's name, his request and Ana's reason. Only Ana is told if she declines. If she accepts, the two are connected once both are online, and the introduction is at the start of their conversation.
4. Ana can mark an accepted introduction Helpful or "Not helpful". That changes who is suggested first next time, and only Ana sees it.

Requests, introductions and answers reach someone who is offline as messages do. Settings turns off all requests or all introductions, and a conversation's menu turns off one person's. The sender isn't told. Blocking someone ends the open requests and introductions between the two.

Tom's page never shows that someone was considered, declined or didn't answer. The section "Limits" says what his computer can tell.

## Public page

Moonlight makes the page on your computer and uploads it to Cloudflare Pages, in your own Cloudflare account. It stays open while your computer is off. To set it up:

1. In Settings on your computer, tick the box under Public page.
2. Press "Get a token", which lists the steps, then "Open Cloudflare". It opens with a form already filled in, for a token that can edit Cloudflare Pages and D1 databases, and read your account's name. Paste the token into Moonlight and choose a username, which gives the page its address. "Use an address without a username" lets you choose any free address ending in `.pages.dev`. If you already hold a username, ticking the box is enough.
3. In a new post, or when you edit one, choose Public.

If you have more than one Cloudflare account, Moonlight lists them by name and you choose one. The token is kept in your Moonlight folder, and the page in your browser never shows it again. You can add your own domain in Cloudflare.

The page never holds your connections, your title, background picture, comments, reactions, follower count, stories or messages, or any post you didn't mark Public. A topic that is a private code from Search is left out. A paid post marked Public shows its title, its price and a link to Moonlight. Its photo, video and text are never uploaded. The page has no script, cookie or form.

When something on the page changes, Moonlight uploads it again, at most once a minute. Settings shows "Updating…", then the time of the last upload. While Cloudflare can't be reached the change waits, and Moonlight tries again each minute. After each upload it deletes the earlier ones, so a post you take down doesn't stay at an older address.

Unticking the box deletes the page and its uploads from Cloudflare, once you confirm. A page at a username's address goes back to the small page instead, so the name stays yours. Until Cloudflare has the small page, Settings keeps showing your page as on. If Cloudflare refuses the token, Settings asks for a new one. Without one, delete the page in Cloudflare yourself.

"Save as a website" writes the same page to a new folder in Downloads, for any other host. It needs no Cloudflare account.

## Follow from the page

In Search, enter the page's address under "Follow a page". Home shows its public posts straight away, even while the creator is offline. An address on the creator's own domain works as well as one ending in `.pages.dev`. Following, on your Profile, lists each page you follow, with an Unfollow button.

If "Let anyone follow you" is ticked in the creator's Settings, your computer then asks to follow them. That completes when you are both online. From then on you also get the posts for followers, and you can react, comment and buy. If it isn't ticked, you keep getting public posts only.

Beside the page, Moonlight uploads a file named `moonlight.json`. It holds the 50 newest public posts, the names of their files, and a signature made by the creator's computer. It also lists the ids of deleted posts that were once public. Your computer checks the signature, and refuses a file that is changed, older than the last one it read, or signed by someone else. It checks each photo and video against the signed list too. Whoever holds the Cloudflare account can take the page away, but can't put words in the creator's mouth.

A post keeps one id however it reaches you, so Home shows it once. The creator's computer gives each post a number, and a higher one each time the post changes. The highest number wins, and your own clock plays no part. If two copies have the same number, the one from the creator or a supporter is kept.

Your computer reads the page only when neither the creator nor a supporter gives you the posts. That is about every half hour. It is about every three hours while a supporter is connected, and never while you are Hidden. A read shows your internet address to Cloudflare, or to whoever runs the host, as opening the page in a browser does. The request holds no name, no key, no cookie and nothing that says it comes from Moonlight. Your computer reads only from the page's own address, follows no redirect, and stops a download that is too large or too slow.

An edit or a deletion reaches you by whichever route is first, and an older copy can't undo it. A post changed from Public to "Connections and followers" stays with a follower who has it, and goes from someone who only follows the page. If the page is turned off, its posts go from people who only follow the page.

## Sell a post

A post can have a price, which covers all its photos and videos. Payment goes from the buyer to your own Stripe account, and the publisher of Moonlight never holds it. To set it up:

1. In Settings on your computer, under Payments, press "Get a key", then "Open Stripe". Stripe's form opens with the permissions filled in. Press "Create key" and copy the key.
2. Back in Settings, enter the key and choose a currency. A key that starts `rk_test_` takes no real money.
3. In a new post, choose Paywall, then enter a price and a title.

Moonlight checks the key by making a payment link and turning it off again. It refuses a key that can make refunds or reach payouts. The key is kept in your Moonlight folder, and the page never shows it again.

Until someone pays, their computer gets only the title, the price and a preview at most 40 pixels wide. It also learns whether the post is a photo, a video or text, and how many photos and videos a post of several has.

When they press the button on the post, your computer asks Stripe for a payment link for them. They pay on Stripe's own page by card. Your computer then asks Stripe whether that link was paid, and sends the post. It asks every 5 seconds at first, and every 10 minutes after a quarter of an hour. Your computer must be online for someone to buy a post and for it to reach them.

A buyer keeps what they paid for, even after you delete the post or take their access away. Deleting a post takes it off sale at once. Your computer keeps the files until everyone who paid has all of them and every open payment link has run out, a day later. A payment link left unpaid for a day is turned off. Make refunds in Stripe.

Stripe knows who you are, and sees the title and price of each sale and the buyer's card details. You see the buyer's payment details in Stripe. Moonlight sends Stripe no name, no key and nothing else from the post. Stripe's own rules say what may be sold, and they ban adult content.

## Take tips

A tip is any amount someone chooses to give you, once. It uses the same Stripe key as paid posts and needs no other permission.

1. Add your Stripe key, as above.
2. In Settings, under Payments, tick Tips.

A Tip button then shows on your profile, your posts and your stories, for everyone who may see your posts. They choose 2, 5 or 10 in your currency, or enter another amount up to 1,000. A connection can add a note. The least is 0.30 in pounds and 0.50 in the other currencies. They pay on Stripe's own page by card.

Your computer makes the payment link and asks Stripe whether it was paid, as it does for a paid post. It must be online for someone to start a tip. When Stripe says the tip was paid, their conversation shows "Tipped £5", with a connection's note. Only your computer can add that message, and nobody else you know sees it. The person who tipped can't change or delete it.

A payment link left unpaid for a day is turned off, and you get no message. Unticking Tips turns off every open link. A payment already under way can still finish, and still counts as a tip. Stripe sees the amount and the word "Tip", and never the note.

## Take subscriptions

People can pay you a monthly price to see your subscriber posts. You set one price, and it opens every subscriber post, old and new. To set it up:

1. Give your Stripe key the three permissions for subscriptions, listed above. A key saved without them still sells posts and takes tips. Settings names each one it needs. If Stripe gives you a new key, remove the old one in Settings and enter the new one. Then set the monthly price again.
2. In Settings on your computer, under Payments, press Set up beside Subscriptions, then "Get the link" for the steps. "Open Stripe" opens Stripe's Customer portal settings, in test mode when your key is a test key. Check that "Cancel subscription" is on, press "Activate link" and copy the link.
3. Back in Settings, enter the monthly price, up to 1,000, and paste the link.
4. In a new post, choose Subscribers.

A Subscribe button with the price then shows on your profile, for everyone who may see your posts. They pay on Stripe's own page by card, and Stripe charges the card each month. Your computer must be online for someone to subscribe and for the posts to reach them. Someone who hasn't subscribed gets no subscriber post, and no sign that one exists.

Your computer asks Stripe about each subscription once a day. If a payment is missed, the subscriber keeps access for 3 days after the paid month ends. Then their Moonlight deletes your subscriber posts, and keeps any posts they bought. If your computer was off when a payment was due, it asks Stripe before it ends anyone's access.

To cancel, the subscriber presses the subscription button on your profile, then Cancel subscription. It opens Stripe's page, where they sign in with the email address they paid with. They keep access until the paid month ends.

A new price is for new subscribers only. Turning subscriptions off closes them to new people, and current subscribers keep paying and keep access. Removing your key doesn't stop them either. Settings then shows how many are still running, and you end those in Stripe. Without a key, Moonlight can't tell who has paid, so access ends 3 days after the month last seen as paid.

Stripe takes its card fee, and a further fee for subscriptions. The publisher of Moonlight takes nothing. Stripe sees the price and the words "Monthly subscription", and no post. Make refunds in Stripe.

## Open a shop

You can sell things you send, to anyone who has the link. Buyers on Moonlight and buyers on the web share one shop and one stock count. The user guide says how to set it up. This is how it works:

1. Each size of each product is a product in your own Stripe account, and Stripe holds its name and price. Your computer reads them again every 10 minutes, so a change you make in Stripe shows in Moonlight.
2. When you open the shop, Moonlight adds a checkout to your public page in your own Cloudflare account. It is a Cloudflare Pages Function, `src/checkout/worker.js`. Its D1 database holds the stock, the prices and what is held for people who are paying. It works while your computer is off.
3. The checkout has its own Stripe key, which can only make and read checkout sessions. Moonlight refuses a key that can reach refunds or payouts. The key is a secret in your Cloudflare account.
4. Pressing Pay holds the items for 30 minutes. The checkout works out the total from its own prices, never the buyer's. If they don't pay, the items go back on sale. One internet address can hold five unpaid baskets.
5. A buyer on Moonlight sends their address straight to your computer, and neither Stripe nor Cloudflare gets it. A buyer on the web types it on Stripe's page, and your computer fetches it from Stripe.
6. Orders, addresses and messages about them are in `shop.db`, an SQLite file in your Moonlight folder. Addresses are deleted 90 days after the order is sent, or after the number of days you set. Stripe keeps its own copy of web orders.
7. A backup is one file, sealed with your passphrase. Without a backup, products and web orders can still be read back from Stripe.

## Limits

- The shop has been tried with a real Cloudflare account and Stripe's test payments, on the web and between two copies of Moonlight on one computer. It has not been tried with real money.
- Moonlight works out no tax, and makes no refunds. Make them in Stripe, and the order then says Refunded.
- Someone on 0.13.5 or before sees no shop on Moonlight. They can buy from its web address.

- Subscriptions have been tested with a made-up Stripe, not yet with Stripe's test payments or real money.
- Blocking a subscriber, or unticking them, takes their access away but doesn't stop the monthly charge. End it in Stripe. A subscriber who blocks you is shown the link to cancel.
- Someone running changed software could keep subscriber posts after their subscription ends. They could also pass on the feed's key, which opens that feed until a new one starts. They get nothing posted after the new feed starts.
- When a follower's subscription ends, the 50 newest subscriber posts are sent again to every other subscribed follower, in the new feed.
- Moonlight keeps your 50 newest subscriber posts on a subscriber's computer, besides the 50 newest others.
- Someone on a version without subscriptions sees no Subscribe button and gets no subscriber post.
- Someone blocked keeps what they have already seen. If they know the topics, they can still read a new profile under them and recognise whose it is. They can tell from it that its owner is online. A block covers one identity, so they could also come back with a new one.
- People who are connected can see each other's internet address, unless they use a VPN. So can a follower and the person they follow.
- Privacy shows "No VPN found" when Moonlight's traffic leaves the computer by an ordinary network. Moonlight asks the computer which network it would use, and contacts nobody. It can't see a VPN that runs on the router. It takes a work network's VPN for any other. A VPN that leaves some apps out may count as found even when Moonlight is one of them.
- Followers who fetch from a supporter can see that supporter's internet address, and the supporter can see theirs. They may be strangers to each other. Anyone who has a feed's key can find the addresses of the computers passing it on. The page says so under "Help share".
- The computers that hold a profile can see the address it came from. They can't read it without the words, but someone who guessed the words could join the network near that topic to collect addresses. A VPN hides them.
- A registered username is public. Anyone can open its page, with or without Moonlight.
- Looking up a username shows the searcher's internet address, and the name they looked up, to Cloudflare. The person looked up isn't told. The username of each contact is looked up again about once a day. A VPN hides the address.
- Asking to connect by username shows the sender's internet address to about 20 computers on Holepunch's network, as a request on a topic does.
- A username says who holds the name now. It doesn't say who they are. Compare it with the one on a site you already trust.
- Moonlight can warn that a username changed hands only if this copy met the earlier holder.
- Cloudflare holds the names. If you lose your Cloudflare account, or Cloudflare closes it or takes the page down, the username finds nobody. Someone else could then take it. Your conversations and follows stay.
- Someone could register a name before the person it suits. Moonlight can't take a name from anyone.
- Usernames have been registered and looked up with a real Cloudflare account. Two usernames in one real account have not been tried.
- Someone on a version before usernames can't look one up in Search. On 0.8.0 they can still follow its address as a page.
- A website is confirmed only as a whole, by its home page. A page inside a larger site can't be, such as a profile on Instagram, X, TikTok, YouTube, Facebook or LinkedIn, or a page on Linktree. Put the username there for people to compare.
- A checked website sees the internet address of the person who pressed Check. A confirmed mark means the two named each other at that moment, and lasts until Moonlight restarts.
- A contact on 0.7.0 or before has no key to compare, so a second person with their name is marked "May not be your contact".
- Some pairs of networks can't connect directly, mostly mobile and office ones and some VPNs. There is no other route, so those two can't message.
- One pair of networks has been tested: home Wi-Fi in one place, and a phone's mobile hotspot. The two computers connected directly within about 15 seconds of the change of network. A 900 KB photo took 2 to 9 seconds, and slower at first, right after the change.
- Someone may be on Stripe's page while you block them, take their access away or remove your key. They can still finish paying, and may get nothing. Refund them in Stripe.
- Search engines and visitors can keep a public post after you take it down. Cloudflare holds a copy of what is on the page, and can remove it.
- Nobody can count the people who only follow a page. They are not in the follower count, and the creator can't see or block them. Someone blocked can still read the public page, as anyone can, but their follow never completes.
- The first time you follow a page, you trust the address. Someone who holds the Cloudflare account could put another person's page there before then. Once you follow, they can't replace the creator. They could only hold back what is new, or show an older page to someone new.
- A follow from the page needs the address the page opens at. An address that only redirects, such as one with `www.` in front, is refused.
- A change reaches someone who only follows the page at their next read, up to about 40 minutes later. A page that has gone is read once more before its posts go.
- Followers get posts from the page only once both copies have a version of Moonlight that has this. Older versions keep working beside it, and don't read the page.
- A post holds up to 4 photos or videos. Each can be any size the disk has room for. One of over 50 MB, in a post, a story or a shop, comes to a reader only when they press Download. Someone on 0.14.0 or before doesn't see it.
- A story, a message and a post made by an AI app hold one.
- Someone on 0.11.0 or before who buys a post with several photos or videos gets only the first. The rest arrive once they update and both computers are online.
- Cloudflare takes files of up to 25 MB, so a post with a larger photo or video can't be Public unless it is paid.
- The public page has been tried with a real Cloudflare account.
- Cloudflare's free plan allows 500 builds a month. Its documents don't say whether these uploads count.
- Paid posts have been tested with Stripe's test payments, not yet with real money.
- Tips have been tested with a made-up Stripe, not yet with Stripe's test payments or real money.
- One person can have 10 unpaid tips waiting. Each unpaid tip counts for about two days.
- Someone on a version without tips sees no Tip button.
- A message sent while a photo is on its way arrives after the photo.
- Someone on a version before 0.5.0 sees the original of an edited or deleted message until they update. The change is sent once they do.
- A new person's profile, and a request to connect, take about 5 to 25 seconds to arrive.
- If a computer loses its connection or sleeps, it shows as online for about 18 seconds more.
- A message to someone offline can be collected without its sender only once one of the recipient's connections holds it. Until then it waits on the sender's computer, through restarts. Files, calls, view-once photos, tips, orders and group messages still need both computers online.
- A connection who holds a sealed message can see that something waits for the recipient, and when it came. They can also see its size to the nearest 8 KB and the internet address that left it. The address can show who the sender is, unless they use a VPN. They can also tell that several messages came from the same sender. They can't read the message or see the sender's name.
- Sealed messages use HPKE, a published standard (RFC 9180), through the package `@hpke/core`. The package passes the standard's own tests. Nobody has formally audited it.
- A connection holds a message for up to 30 days, and up to 100 from one sender. They hold up to 1,000 for one person, and up to 100 MB in all. What doesn't fit waits on the sender's computer.
- Someone on a version before 0.16.0 gets messages only while both computers are online, and holds none for others.
- Someone on version 0.16.1 or earlier can't receive requests or introductions. Referrals shows them as "Can't receive requests".
- The person who introduces two others makes the code their computers meet with. Someone running changed software could answer in one of their places, under that name. Two people who were introduced should compare their security code.
- When an introduction is accepted, the computer of the person who asked gets the code and the reason before the two are connected. The page shows nothing until then, but someone who reads their own data file could tell that a person accepted. It holds no name, unless the reason gives one.
- Two people who were introduced must be online at the same time to connect. If that doesn't happen within 30 days, or one of them has blocked the other, they aren't connected and neither is told why.
- Tom can be connected to at most 20 people by Ana for one request. If more accept, Tom isn't connected to them, and Ana sees no answer.
- Someone who holds a sealed request, introduction or answer can tell no more about it than about a message.
- While two introduced people look for each other, the public network can see that two internet addresses look up the same scrambled value. It can't tell what it is for.
- The first contact with the network is through three public computers that Holepunch runs.
- Anyone who guesses a topic can read the names and descriptions under it.
- Details in `~/.moonlight` aren't encrypted. They rely on the computer's own disk encryption.
- A call's sound arrives about a fifth of a second late on one computer, and later over the internet. Its video is a run of still pictures, about 10 a second.
- One call with sound and video has been made between two computers, with a real microphone and camera. Other browsers and other pairs of networks haven't been tried.
- An AI app that can also read files or run commands on your computer could read your private link from Moonlight's folder and act without approval. Approval protects you from what others write to you, not from a program with the run of your computer.
- The AI reads other people's words marked as theirs. A message written to trick it can still mislead what it tells you, so read each card before you approve it.
- AI access has been tried on a Mac, with Claude Code connecting to it and test programs using the tools. The Moonlight agent has been opened in Claude Code in a terminal there. Neither has been tried on Windows or Linux, or in the Claude desktop app.
- The Moonlight agent opens only Stripe's and Cloudflare's dashboards in Chrome. A Claude Code hook enforces that, and Claude Code skips the hook when `claude -p` runs in a folder you haven't trusted.
- Cloudflare's skills are written for people who build software, and some tell an AI to run commands or use a token. The Moonlight agent has no way to run a command. Another AI app that reads them might.
- An AI app sees photos of up to 700 KB. It gets the name and size of a larger photo, a video or any other file, and can ask to save it in Downloads.
- You get posts from your connections, unless they untick you, and from people you follow. A person can be followed only while "Let anyone follow you" is ticked in their Settings. You find them by searching the same topic, by their username, or by their page's address. Only connections can message each other. A follower and the person they follow can each ask the other to connect, from Followers or Following. Once accepted, the follow becomes a connection. Up to 20 such requests a day are taken. Messages from before stay readable.
- Moonlight keeps each person's 50 newest posts. Up to 500 MB of one person's photos and videos arrive by themselves, and the rest wait for Download.
- "Other people's posts, GB" in Settings limits the photos and videos kept from everyone's posts, stories, shops, public pages and shared posts. It starts at 5 GB. When it is full, the oldest are removed first and wait for Download. Posts you bought or shared on don't count towards it, nor do messages or the storage for helping share.
- A large video from someone you follow needs up to twice its size on the disk while it downloads.
- Moonlight keeps up to 500 unread messages from one person. A later one waits on the sender's computer. It goes once some are read, when the two next connect or the sender writes again.
- Up to 100 requests to connect wait for an answer on each topic. A later one takes the place of a request whose sender has been away for a week. If no sender has been away that long, it is taken once there is room. A sender is away while you search that topic and they are not found on it.
- A follower is counted only once their computer has proved its lasting key. Settings shows how many there are.
- A feed has been tried with 13 followers on one computer, not with thousands of real ones. Moonlight has been started with 100,000 made-up follower records.
- A follower gets a new post from a supporter within seconds. They learn of a new feed or a payment only at their next visit. With 10,000 followers that is about every 17 minutes.
- A new or unticked follower may wait for a supporter they can reach. Where none is online, they wait for one of the creator's own places.
- Taking a follower's access away sends the 50 newest posts to every other follower again, in the new feed. The same happens once the list of what a feed held passes 100 MB.
- The creator's posts take up twice the space on the creator's computer once someone follows, and a supporter's copies do on theirs.
- Someone running changed software could keep a feed's key and give it to others. Those people could then read that feed until a new one starts.
- A follower on a version before this one is served over a link of their own. It takes one of the same places, in turns of 10 minutes. They can't help share. Their messages to the person they follow wait on their computer, and only an updated copy can ask to connect from there.
- Stopping on battery has been tested with a stand-in for the battery. Reading the computer's own power has been tried on a Mac on mains power only.
- The calculation makes made-up people cost time, and does not stop someone with powerful computers. On a topic anyone can search, that person can use up a day's 20 requests, and over days fill that topic's 100 places. Real requests on that topic then wait, and requests on other topics are still taken. Removing the topic clears its requests. The same person can add made-up followers. Each must prove a key of its own, and can be blocked from its conversation's menu. A private code avoids both.
- Search reads up to 100 people a topic at each look and lists up to 100, and those who did the calculation go first. Each computer on Holepunch's network gives up to 20 people for a topic. A flood of made-up entries there can still keep a real person from being found. Moonlight can't prevent that.
- People on 0.7.0 or before don't do the calculation, so they are listed last. At most 5 of their requests and 20 of their new follows are taken on a topic each day. A public page takes 20 new follows a day from computers that didn't do the calculation, and any number from those that did.
- Moonlight holds about 8 MB of answers for one connection at a time. Asks for photos, videos or posts beyond that wait until some have gone. A group's picture waits once 2 MB are held. A connection that leaves more than 16 MB of answers uncollected is closed, and opens again within seconds.
- Moonlight keeps up to 500 MB of the photos and videos that arrive by themselves from one person's messages. After that, each new one waits for Download.
- Moonlight takes no file that would leave less than 500 MB free on the disk.
- A shared post can't always be recalled. A copy stays with a reader until their computer hears from the sharer's, or from a supporter of the sharer. If the sharer's computer never reaches the author's again, the sharer and their readers keep the last version. A screenshot stays, and someone running changed software could keep a copy or go on passing it out.
- Taking a sharer's access away ends their share the next time their computer reaches the author's. Blocking them doesn't, because their computer then can't reach the author's at all.
- One person's shared posts reach a reader up to 30 at a time, and up to 200 MB of their files arrive by themselves. Sharing a thirty-first drops the oldest.
- The author isn't told who shared a post.
- Readers of a shared post can tell which other shared posts have the same author, even if that author changes their name.
- Someone on a version before this one sees no Share button and no shared posts. Everything else still works between them.
- Disappearing messages, view once and stories don't stop a screenshot, and someone running changed software could keep a copy.
- Someone on a version before 0.7.0 gets no disappearing message, view-once photo or story. Those messages wait on the sender's computer until they update.
- A disappearing message is deleted from a computer only while Moonlight runs there. One that is due while it is closed goes the next time it starts. The sender's copy counts from when their computer hears that the message was seen.
- Someone on a version before 0.6.0 can't get a file that needs Download. It waits on the sender's computer until they update, and later messages still arrive.
- A file that was uploaded but never posted or sent is deleted the next time Moonlight starts.
- A security code is hard to fake, not impossible. Someone standing between two people would need about a million million tries to make both codes match. Each try is slow on purpose, so that is thousands of years of one processor's work. A group has no security code.
- Alerts for new messages come only while the page is open in a browser on the computer. The computer must also allow notifications from that browser, in its own notification settings.

## Updates

Moonlight updates itself over Holepunch. Each copy checks a Holepunch drive for a newer version when it starts and every ten minutes after. Settings shows the version you have, and an Install button when a newer one is ready. Nothing is installed until you press it.

Settings shows how much of the update has arrived, and says so when no one online has the rest. You can cancel until it is all here. Once installed, Moonlight restarts by itself, after any call you are on. A copy run from a git checkout never updates itself.

Every file of a release is signed with the publisher's key, and a copy accepts files from that drive alone. A copy that isn't hidden also passes updates on to other copies, so they stay available while the publisher's computer is off. A hidden copy still checks for updates, and passes nothing on.

The agent's user guide, `src/agent/skills/moonlight-guide/guide.md`, is a copy of the website's guide. Copy it again before a release.

To publish a release, raise the version in `package.json`, commit, and run `npm run release "What changed"`. Leave it running so other copies can fetch it. The signing key is kept in `~/.moonlight-release` on the publisher's computer. Keep a copy of that folder somewhere safe: without it, no more updates can be published to the copies already installed.

## Delete Moonlight

In Settings on your computer, press the bin beside Delete Moonlight. It lists what will go. Type your name to confirm. Moonlight then does this, in order:

1. It turns off your open payment links in Stripe and ends the subscriptions people pay you for. The Stripe key this README describes can't end a subscription, so Moonlight asks you to end those in Stripe first. A key with Subscriptions set to write lets Moonlight do it.
2. It deletes your public page and your usernames from Cloudflare. Anyone can then take those names.
3. It removes access from your other devices.
4. It deletes your messages, posts, contacts and keys from the computer, and stops.

The last screen names the folder to put in the bin, which is the one you unzipped. If Cloudflare or Stripe doesn't answer, Moonlight stops and keeps everything on the computer, so you can try again. It also asks you to cancel each subscription you pay for yourself.

Tick "Keep a copy in Downloads" to be able to come back. Your files move to a folder named "Moonlight copy", with a note that says how to return. The copy holds your private keys, and your Cloudflare token and Stripe key if you saved them. With a copy, you can also keep your usernames.

The files of the Moonlight agent are in the folder you put in the bin. If you added Moonlight to another AI app, remove it there yourself.

Messages and posts that other people already have stay on their computers. Moonlight can't delete those.

## Licence

Moonlight is free to use, change and share under the [MIT licence](LICENSE). The skills in `src/agent/cloudflare` are Cloudflare's, under the [Apache License 2.0](src/agent/cloudflare/LICENSE), and are unaltered.
