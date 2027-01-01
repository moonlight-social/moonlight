import { FADES, PERSON_DOES, SHOP_DOES } from "./ai-tools.js";
import { KEPT_MOST } from "./web.js";
import { handleOf, isMeantAsHandle, looksLike, readHandle, whyNot } from "../public/handle.js";
import { fadeSaid, isContact, nameOf, priceSaid, stop } from "./ai-read.js";

const MEDIA_MOST = 4, PEOPLE = ["contact", "following", "follower"], ON = (value) => (value ? "On" : "Off"), COMPUTER = /^(account-|pay-|web-|shop-(key|open|web|keep|csv|backup|restore)$|moonlight-|username-(reserve|give-up)|update-|phone-|call-(start|answer|audio|video|media)$)/;
export const onlyHere = (action) => COMPUTER.test(action);
const step = (action, body = {}) => ({ action, body });
const within = (text, most, what) => (text !== undefined && text.trim().length > most ? stop(`${what} holds up to ${most} characters. This has ${text.trim().length}`) : text?.trim());
const face = (x) => ({ name: x.name, ...(x.username && { username: x.username }), ...(x.key && { key: x.key }), ...(x.kind === "group" && { group: true }) });
const cents = (amount) => (typeof amount === "number" && Number.isFinite(amount) && amount > 0 && Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-6 ? Math.round(amount * 100) : stop("Give an amount such as 3.50"));
const priced = (amount, { least, most, currency }) => { const price = cents(amount); return price >= least && price <= most ? price : stop(`Choose from ${priceSaid(least, currency)} to ${priceSaid(most, currency)}`); };
const picture = (file) => (!file ? stop("Give the picture's path") : file.picture ? file : stop("Use a JPEG, PNG or WebP picture"));
const changed = (label, was, now) => (was === now ? [] : [[label, now || "None", was || "None"]]);
const nameFrom = (text) => { const name = readHandle(text) ?? String(text ?? "").trim().toLowerCase().replace(/^[@＠]/u, ""), why = whyNot(name); return why ? stop(why) : name; };
const topicsFrom = (list) => list?.map((word) => word.trim()).filter(Boolean).map((word) => (isMeantAsHandle(word) ? stop("A username isn't a topic") : word));
const only = (args, list, what) => (list.filter((name) => args[name] !== undefined && args[name] !== false).length > 1 ? stop(what) : null);

const OUT_OF_REACH = { contact: "They're already connected", self: "That's the person's own username", none: "Nobody has that username", away: "Moonlight couldn't look that up. Try again later", looking: "Still looking. Try again in a moment", blocked: "The person blocked them" };

const makers = {
  send_message({ to, text, view_once: once, reply_to: answers }, lens, file) {
    const x = lens.find(to, [...PEOPLE, "group"]), words = within(text, 2000, "A message") ?? "", met = answers && (lens.findMessage(answers) ?? stop("No such message to answer"));
    if (!words && !file) stop("Give the words or a file");
    if (met && met.talk.at !== x.key) stop("That message is in another conversation");
    const quote = met && { from: met.m.mine ? "You" : met.talk.group ? met.m.name || "Someone" : met.talk.name, text: met.m.gone ? "Deleted" : met.m.text || "A file" };
    if (x.kind === "group") {
      if (file) stop("Groups take words only");
      if (x.one.closed) stop("The person who made that group isn't a connection any more");
      return { card: { title: "Send to group", to: face(x), text: words, quote, rows: [["People", x.one.names.map((name) => name || "Someone").join(", ")]] }, steps: [step("group-message", { group: x.key, text: words, re: met?.m.id })], free: !x.doubt };
    }
    if (!isContact(x.one)) stop(`${x.name} isn't connected yet. Ask to connect first`);
    if (once && !(file?.alone)) stop("View once is for a photo or video");
    return {
      card: { title: "Send message", to: face(x), text: words, quote, rows: [...(once ? [["View once", "On"]] : []), ...(x.one.fade ? [["Disappears", `${fadeSaid(x.one.fade)} after being seen`]] : [])] },
      steps: [step("message", { key: x.key, text: words, ...(file && { media: "$file", name: file.name }), ...(once && { once: true }), ...(met && { re: { id: met.m.id, mine: met.m.mine } }) })], free: !file && !x.doubt,
    };
  },
  change_message({ id, text, delete: remove }, lens) {
    const { talk, m } = lens.findMessage(id) ?? stop("No such message"), words = within(text, 2000, "A message"), at = talk.group ? { group: talk.at } : { key: talk.at, mine: m.mine }, to = { name: talk.name, key: talk.at, ...(talk.group && { group: true }) };
    if (m.gone) stop("That message is already deleted");
    const held = m.once ? "View once" : m.text || (m.media?.name ?? "A photo or video");
    if (remove) return { card: { title: "Delete message", to, danger: true, text: held, rows: [["From", m.mine ? "You" : talk.group ? m.name || "Someone" : talk.name], ["Deleted for", m.mine || talk.one.mine ? "Everyone" : "You"]] }, steps: [step(talk.group ? "group-message-delete" : "message-delete", { ...at, id: m.id })] };
    if (!m.mine || m.once) stop("Only messages the person wrote can be edited");
    if (!words) stop("Give the new words");
    return { card: { title: "Edit message", to, text: words, was: m.text, rows: [] }, steps: [step(talk.group ? "group-message-edit" : "message-edit", { ...at, id: m.id, text: words })] };
  },
  publish_post({ text, for: reach = "connections_and_followers", price, title, allow_sharing: share, story }, { v }, file) {
    const words = within(text, story ? 500 : 5000, story ? "A story" : "A post") ?? "", media = file ? "$file" : undefined;
    if (!words && !file) stop("Give the words, a photo or a video");
    if (file && !file.alone) stop("Use a JPEG, PNG or WebP photo, or an MP4 video");
    if (story) {
      if (price !== undefined || title !== undefined || reach !== "connections_and_followers" || share) stop("A story goes to connections and followers. It has no price, title or sharing");
      return { card: { title: "Publish story", text: words, rows: [["For", "Connections and followers"], ["Lasts", "24 hours"]] }, steps: [step("story-create", { text: words, media })], free: !file };
    }
    const subscribers = reach === "subscribers", open = reach === "public";
    if (subscribers && !v.canPostToSubscribers) stop("Subscriptions are off. The person turns them on in Settings");
    if (subscribers && (price !== undefined || share)) stop("A post for subscribers has no price of its own and can't be shared");
    if (price !== undefined && !v.pay) stop("Selling needs the person's Stripe key, which they add in Settings");
    const amount = price === undefined ? undefined : priced(price, v.pay), named = within(title, 80, "A title"), sharing = !subscribers && (share ?? v.allowShare) === true;
    if (amount !== undefined && !named) stop("A post on sale needs a title");
    if (amount === undefined && named) stop("Only a post on sale has a title. Put it in the words");
    return {
      card: { title: "Publish post", text: words, rows: [["For", subscribers ? "Subscribers" : open ? "Anyone on the web" : "Connections and followers"], ...(open && !v.web ? [["Public page", "Off"]] : []), ...(amount === undefined ? [] : [["Price", priceSaid(amount, v.pay.currency)], ["Title", named]]), ...(subscribers ? [] : [["Sharing", sharing ? "Allowed" : "Off"]])], paid: amount !== undefined },
      steps: [step("post-create", { text: words, media: media ? [media] : [], ...(!subscribers && { share: sharing }), ...(open && { public: true }), ...(subscribers && { subscribers: true }), ...(amount !== undefined && { price: amount, title: named }) })], free: !file,
    };
  },
  change_post({ id, text, title, for: reach, allow_sharing: share, delete: remove }, lens) {
    const x = lens.findPost(id), { p } = x;
    if (!x.mine) stop("Only the person's own posts can be changed");
    if (remove) return { card: { title: x.story ? "Delete story" : "Delete post", danger: true, text: p.text, rows: [...(p.title ? [["Title", p.title]] : []), ...(p.media.length ? [["Files", String(p.media.length)]] : []), ...(p.sold ? [["Sold", String(p.sold)]] : []), ...(p.comments?.length ? [["Comments", String(p.comments.length)]] : [])] }, steps: [step(x.story ? "story-delete" : "post-delete", { id: p.id })] };
    if (x.story) stop("A story can't be edited. Delete it and publish another");
    const words = within(text, 5000, "A post") ?? p.text, named = within(title, 80, "A title") ?? p.title, open = reach === undefined ? p.public === true : reach === "public", sharing = share ?? p.sharing === true;
    if (title !== undefined && !p.price) stop("Only a post on sale has a title");
    if (p.subscribers && (reach !== undefined || share)) stop("A post for subscribers stays with them");
    const rows = [...changed("Title", p.title, named), ...changed("For", p.public ? "Anyone on the web" : "Connections and followers", open ? "Anyone on the web" : "Connections and followers"), ...changed("Sharing", p.sharing ? "Allowed" : "Off", sharing ? "Allowed" : "Off")];
    if (!rows.length && words === p.text) stop("That changes nothing");
    return { card: { title: "Edit post", text: words, ...(words !== p.text && { was: p.text }), rows }, steps: [step("post-edit", { id: p.id, text: words, title: named, ...(!p.subscribers && { public: open, share: sharing }) })], held: p.rev };
  },
  respond_to_post({ id, reaction, comment, comment_id: at, delete_comment: remove, share, block_writer: bar }, lens) {
    const x = lens.findPost(id), { p } = x, key = x.who?.key, by = x.mine ? "You" : nameOf(x.who ?? p), quote = { from: by, text: p.title || p.text || (p.locked ? "Not bought" : "A photo or video") }, words = within(comment, 500, "A comment"), c = at && (lens.commentsOf(x).find((one) => lens.commentRef(x, one) === at) ?? stop("No such comment"));
    if ([reaction !== undefined, comment !== undefined, remove === true, share !== undefined, bar === true].filter(Boolean).length !== 1) stop("Give one of a reaction, a comment, a comment to delete, share or block_writer");
    if (bar) {
      if (!x.passed || p.key) stop("Only the writer of a shared post who isn't a connection. Use manage_person for the rest");
      return { card: { title: "Block writer", danger: true, quote, rows: [["Writer", nameOf(p)]] }, steps: [step("pass-block", { by: p.by, id: p.id })] };
    }
    if (share !== undefined) {
      const shared = x.passed ? p.mine : p.share?.mine, with_ = lens.v.followers ? "Connections and followers" : "Connections";
      if (!x.passed && !(p.share && x.who)) stop("The writer hasn't allowed sharing");
      if (Boolean(shared) === share) stop(share ? "It's already shared" : "It isn't shared");
      return { card: { title: share ? "Share post" : "Stop sharing post", quote, rows: share ? [["With", with_]] : [] }, steps: [share ? step("pass-on", x.passed ? { by: p.by, id: p.id } : { key, post: p.id }) : step("pass-undo", { by: x.passed ? p.by : p.share.by, id: p.id })] };
    }
    if (x.passed || x.story) stop("Only posts take reactions and comments");
    if (p.locked) stop("That post hasn't been bought");
    if (remove) {
      if (!c) stop("Give comment_id");
      if (!x.mine && !c.mine) stop("Only the person's own comments can be deleted there");
      return { card: { title: "Delete comment", danger: true, quote, text: c.text, rows: [["From", c.mine ? "You" : c.name || "Someone"]] }, steps: [step("comment-delete", { key, post: p.id, comment: c.id })] };
    }
    if (comment !== undefined) return words ? { card: { title: "Comment", quote, text: words, rows: [] }, steps: [step("comment", { key, post: p.id, text: words })] } : stop("Give the comment");
    return { card: { title: reaction ? "React" : "Take back reaction", quote: c ? { from: c.mine ? "You" : c.name || "Someone", text: c.text } : quote, rows: reaction ? [["Reaction", reaction]] : [] }, steps: [step("react", { key, post: p.id, comment: c?.id, emoji: reaction })] };
  },
  find_people({ topics, username, page, stop: end, remove }, { v }) {
    only({ topics, username, page }, ["topics", "username", "page"], "Search one way at a time");
    if (username) { const handle = handleOf(nameFrom(username)); return { card: { title: "Look up username", rows: [["Username", handle]] }, steps: [step("topic-add", { word: handle })] }; }
    if (page) return { card: { title: "Follow page", rows: [["Address", page.trim()]] }, steps: [step("site-follow", { address: page.trim() })] };
    const words = [...new Set(topicsFrom(topics) ?? [])];
    if (end || remove) {
      const known = words.map((word) => v.topics.find((t) => t.word.toLowerCase() === word.toLowerCase())?.word ?? stop(`"${word}" isn't on the profile`));
      if (!known.length && remove) stop("Say which topics");
      return known.length ? { card: { title: remove ? "Remove topics" : "Stop searching", rows: [["Topics", known.join(", ")]] }, steps: known.map((word) => (remove ? step("topic-remove", { word }) : step("topic", { word, on: false }))) } : { card: { title: "Stop searching", rows: [["Topics", "All"]] }, steps: [step("stop")] };
    }
    if (!words.length) stop("Give topics, a username or a page");
    if (words.some((word) => word.includes(","))) stop("Give each topic by itself");
    if (!v.page.text) stop("Searching shows a description. Add one with change_profile first");
    return { card: { title: "Search topics", rows: [["Topics", words.join(", ")], ["Searchers see", [v.name, v.page.text].filter(Boolean).join(". ")]] }, steps: [step("topic-add", { word: words.join(", ") })] };
  },
  manage_person({ person, do: act, note, after, delete_messages: forget }, lens) {
    const { v } = lens, from = (...kinds) => lens.find(person, kinds), plain = (x, title, steps, rows = [], more = {}) => ({ card: { title, to: face(x), rows, ...more }, steps: [steps] });
    if (!PERSON_DOES.includes(act)) stop("No such action");
    const said = (x) => (x.one.text ? { about: x.one.text } : {});
    const alike = (...names) => { const known = v.people.find((p) => !p.follower && [p.name, p.username?.slice(1)].filter(Boolean).some((one) => names.filter(Boolean).some((name) => looksLike(name, one)))); return known ? [["Warning", `May not be your contact ${known.name || known.username}`]] : []; };
    const warned = (o) => (o.former !== undefined ? [["Warning", `@${o.name} used to belong to ${o.former || "someone else"}`]] : alike(o.called, o.now));
    const reachable = (x) => { const why = OUT_OF_REACH[x.one.state]; if (why) stop(why); };
    if (act === "ask_to_connect") {
      const x = from("found", "following", "follower", "contact");
      if (x.kind === "contact") stop("They're already connected");
      if (x.kind !== "found") return plain(x, "Ask to connect", step("connect", { key: x.key }));
      if (x.one.asked || x.one.waits) stop("They've already been asked");
      if (!x.sought) return plain(x, "Ask to connect", step("ask", { pub: x.one.pub }), [["Topic", x.one.word]], said(x));
      reachable(x);
      if (!x.one.asks) stop("They aren't taking requests by username");
      return plain(x, "Ask to connect", step("username-ask", { name: x.one.name }), warned(x.one), said(x));
    }
    if (act === "accept_request" || act === "decline_request") {
      const x = from("request"), yes = act === "accept_request";
      return plain(x, yes ? "Accept request" : "Decline request", x.one.key ? step(yes ? "connect" : "connect-decline", { key: x.one.key }) : step(yes ? "accept" : "decline", { pub: x.one.pub }), yes && x.one.pub ? alike(x.one.name) : [], said(x));
    }
    if (act === "follow") {
      const x = from("found", "follower", "following");
      if (x.kind === "following") stop("They're already followed");
      if (x.kind === "follower") return plain(x, "Follow back", step("follow-back", { key: x.key }));
      if (x.sought) reachable(x);
      if (x.one.state === "following") stop("They're already followed");
      if (!x.one.open && !x.one.follow) stop("They don't let anyone follow them");
      return plain(x, "Follow", x.sought ? step("username-follow", { name: x.one.name }) : step("follow", { pub: x.one.pub }), x.sought ? warned(x.one) : [], said(x));
    }
    if (act === "unfollow") { const x = from("page", "following"); return plain(x, "Unfollow", step(x.kind === "page" ? "site-leave" : "unfollow", { key: x.key })); }
    if (act === "unblock") return plain(from("blocked"), "Unblock", step("unblock", { key: from("blocked").key }));
    if (act === "hang_up") return v.call ? plain(from(...PEOPLE), "End call", step("call-end", { call: v.call.key === from(...PEOPLE).key ? v.call.id : stop("They aren't on the call") })) : stop("There's no call");
    const x = from(...PEOPLE), { key, one: p } = x, linked = () => (isContact(p) ? null : stop(`${x.name} isn't connected yet`));
    if (act === "block") return plain(x, "Block", step("block", { key, forget: forget === true }), [["Messages", forget ? "Deleted" : "Kept"]], { danger: true });
    if (act === "let_see_posts" || act === "stop_seeing_posts") return plain(x, "Change who sees your posts", step("share", { key, on: act === "let_see_posts" }), [["Your posts", act === "let_see_posts" ? "Shown" : "Hidden", p.mayPhoto ? "Shown" : "Hidden"]]);
    if (act === "disappearing_messages") { linked(); if (!Object.hasOwn(FADES, after ?? "")) stop("Give `after`"); return plain(x, "Disappearing messages", step("fade", { key, after: FADES[after] }), [["After being seen", FADES[after] ? fadeSaid(FADES[after]) : "Off", p.fade ? fadeSaid(p.fade) : "Off"]]); }
    if (act === "private_note") { const words = within(note ?? "", 1000, "A note"); return plain(x, words ? "Save private note" : "Delete private note", step("note", { key, text: words }), [], { text: words, ...(p.note && { was: p.note }) }); }
    if (act === "help_share" || act === "stop_helping") return p.canHelp ? plain(x, act === "help_share" ? "Help share their posts" : "Stop helping", step("help", { key, on: act === "help_share" }), act === "help_share" ? [["Their followers", "Can see your internet address"]] : []) : stop("They can't take help");
    if (act === "checked_code" || act === "unchecked_code") return plain(x, "Security code", step("checked", { key, on: act === "checked_code" }), [["Marked", act === "checked_code" ? "Same as theirs" : "Not checked"]]);
    if (act === "mark_read") return plain(x, "Mark read", step("read", { key }), p.fade ? [["Disappears", `${fadeSaid(p.fade)} from now`]] : []);
    linked();
    if (v.call) stop("There's already a call");
    if (!p.online) stop(`${x.name} is offline`);
    return plain(x, "Call", step("call-start", { key }), [], { call: true });
  },
  manage_referrals({ do: act, looking_for: wanted, people, request: id, person, reason }, lens) {
    const names = (list) => list.map((x) => `${x.name}${x.username ? ` ${x.username}` : ""}`).join(", ");
    if (act === "ask") {
      const text = within(wanted, 300, "A request") || stop("Say who they're looking for in `looking_for`"), chosen = people?.map((one) => lens.find(one, ["contact"])), all = chosen ?? lens.pools().filter((x) => x.kind === "contact" && x.one.takesReferrals), to = [...new Map(all.map((x) => [x.key, x])).values()], not = to.find((x) => !x.one.takesReferrals);
      if (not) stop(`${not.name} can't receive requests`);
      if (!to.length) stop("None of their connections can receive requests yet");
      return { card: { title: "Ask for a referral", text, rows: [["To", names(to)], ["Shown to others", "A connection may show your name and request to the person they introduce"]] }, steps: [step("referral-ask", { text, to: to.map((x) => x.key) })] };
    }
    if (act !== "introduce") stop("No such action");
    const { one, asker } = lens.findRequest(id), x = lens.find(person, ["contact"]), why = within(reason, 500, "A reason") || stop("Give the reason");
    if (x.key === one.from) stop("Choose someone else. They made the request");
    if (!x.one.takesReferrals?.introductions) stop(`${x.name} isn't taking introductions`);
    if (lens.v.referrals.made.some((made) => made.asker === one.from && made.request === one.id && made.to === x.key)) stop("They've already been introduced");
    return { card: { title: "Introduce", to: face(x), quote: { from: asker, text: one.text }, text: why, rows: [["To", asker], ["Both read this", `${asker} and ${x.name}`]] }, steps: [step("referral-introduce", { from: one.from, id: one.id, to: x.key, reason: why })] };
  },
  manage_group({ do: act, group, name, people }, lens, file) {
    const named = within(name, 40, "A group's name"), who = (people ?? []).map((one) => lens.find(one, ["contact"])), keys = [...new Set(who.map((x) => x.key))], said = who.map((x) => `${x.name}${x.username ? ` ${x.username}` : ""}`).join(", ");
    if (act === "create") {
      if (!named || !keys.length || keys.length > 20) stop("Give a name and up to 20 people");
      return { card: { title: "Create group", rows: [["Name", named], ["People", said]] }, steps: [step("group-create", { name: named, members: keys })] };
    }
    const x = lens.find(group, ["group"]), g = x.one, to = face(x), mine = () => (g.mine ? null : stop("Only the person who made the group can do that")), made = (title, action, body, rows = [], more = {}) => ({ card: { title, to, rows, ...more }, steps: [step(action, { group: g.id, ...body })] });
    if (act === "mark_read") return made("Mark read", "group-read", {});
    if (act === "leave") return g.mine ? stop("The person made this group. Delete it instead") : made("Leave group", "group-leave", {}, [], { danger: true });
    mine();
    if (act === "delete") return made("Delete group", "group-delete", {}, [["People", g.names.join(", ")]], { danger: true });
    if (act === "rename") return named ? made("Rename group", "group-members", { name: named, members: g.members }, changed("Name", g.name, named)) : stop("Give the new name");
    if (act === "remove_picture") return made("Remove group picture", "group-photo-remove", {});
    if (act === "set_picture") { picture(file); return { card: { title: "Change group picture", to, rows: [] }, steps: [step(`group-photo/${g.id}`, "$picture")] }; }
    if (!keys.length) stop("Say who");
    const members = act === "add_people" ? [...new Set([...g.members, ...keys])] : g.members.filter((key) => !keys.includes(key));
    if (members.length === g.members.length) stop(act === "add_people" ? "They're already in the group" : "They aren't in the group");
    if (!members.length) stop("A group needs someone in it. Delete it instead");
    if (members.length > 20) stop("A group holds up to 20 people");
    return made(act === "add_people" ? "Add to group" : "Remove from group", "group-members", { members }, [["People", said]]);
  },
  change_profile({ name, title, description, topics, photo, background, remove }, { v }, file) {
    const worded = [name, title, description, topics].some((value) => value !== undefined);
    if ([worded, photo !== undefined, background !== undefined, remove !== undefined].filter(Boolean).length !== 1) stop("Change the words, or one picture, at a time");
    if (remove) return { card: { title: remove === "photo" ? "Remove photo" : "Remove background", danger: true, rows: [] }, steps: [step(remove === "photo" ? "photo-remove" : "cover-remove")] };
    if (!worded) { picture(file); return { card: { title: photo ? "Change photo" : "Change background", rows: [] }, steps: [step(photo ? "photo" : "cover", "$picture")] }; }
    const words = topicsFrom(topics), next = { name: within(name, 40, "A name") ?? v.name, title: within(title, 80, "A title") ?? v.page.title, text: within(description, 280, "A description") ?? v.page.text }, was = v.topics.map((t) => t.word).join(", ");
    if (!next.name) stop("Give a name");
    if (words?.some((word) => word.includes(","))) stop("Give each topic by itself");
    const rows = [...changed("Name", v.name, next.name), ...changed("Title", v.page.title, next.title), ...changed("About you", v.page.text, next.text), ...(words ? changed("Topics", was, words.join(", ")) : [])];
    return rows.length ? { card: { title: "Change profile", rows }, steps: [step("page-save", { ...next, ...(words && { topics: words.join(", ") }) })] } : stop("That changes nothing");
  },
  change_settings({ setting, on, value, page_text: about }, lens) {
    const { v } = lens, needs = () => (typeof on === "boolean" ? on : stop("Give `on`")), flip = (label, was, action, body = {}) => (needs() === was ? stop(`It's already ${was ? "on" : "off"}`) : { card: { title: "Change setting", rows: [[label, ON(on), ON(was)]] }, steps: [step(action, { on, ...body })] });
    const limit = (label, name, unit = "") => (typeof value === "number" ? { card: { title: "Change setting", rows: [[label, `${value}${unit}`, `${v.sharing[name]}${unit}`]] }, steps: [step("sharing", { [name]: value })] } : stop("Give a number as `value`"));
    const act = (title, action, body = {}, rows = [], more = {}) => ({ card: { title, rows, ...more }, steps: [step(action, body)] });
    const updating = (state, title, action) => (v.update?.state === state ? act(title, action, {}, v.update.next ? [["Version", v.update.next]] : []) : stop("There's no update to do that with"));
    return ({
      stay_visible: () => flip("Stay visible when the browser is closed", v.broadcast, "broadcast"),
      hidden: () => flip("Hidden", v.hidden, "hide"),
      let_anyone_follow: () => flip("Let anyone follow you", v.openFollow, "open-follow"),
      requests_by_username: () => flip("Requests by username", v.username.on, "username-on"),
      tips: () => (v.pay ? flip("Tips", v.tips, "tips") : stop("Tips need the person's Stripe key, which they add in Settings")),
      subscriptions: () => {
        if (!v.pay) stop("Subscriptions need the person's Stripe key, which they add in Settings");
        const was = v.monthly?.on === true, amount = value === undefined ? v.monthly?.amount : priced(Number(value), v.pay), page = within(about, 500, "What subscribers get") ?? v.monthly?.page ?? "";
        if (needs() && !amount) stop("Give the monthly price as `value`");
        return act("Change setting", "pay-monthly", { on, amount, page }, [["Subscriptions", ON(on), ON(was)], ...(on ? changed("Monthly price", v.monthly ? priceSaid(v.monthly.amount, v.pay.currency) : "", priceSaid(amount, v.pay.currency)) : [])], on && page ? { text: page } : {});
      },
      public_page: () => {
        if (needs() === Boolean(v.web)) stop(`It's already ${on ? "on" : "off"}`);
        if (!on) return act(v.web.named ? "Turn off public page" : "Delete public page", "web-off", {}, [["Address", v.web.address], ...(v.web.named ? [["Username", "Kept"]] : [])], { danger: true });
        return v.username.name ? act("Turn on public page", "web-on", {}, [["Address", v.username.link]]) : stop("The person turns this on in Settings, because it needs their Cloudflare token");
      },
      save_public_page: () => act("Save as a website", "web-save"),
      username: () => {
        if (!v.username.hasToken) stop("The person registers a username in Profile, because it needs their Cloudflare token");
        const name = nameFrom(value);
        if (name === v.username.name) stop("That's already their username");
        if (v.username.kept.length >= KEPT_MOST && !v.username.kept.some((one) => one.name === name)) stop("They can keep one old username. Give it up first");
        return act("Register username", "username-reserve", { name }, [["Username", handleOf(name), v.username.handle || "None"]]);
      },
      give_up_username: () => {
        const name = nameFrom(value), held = [v.username.name, ...v.username.kept.map((one) => one.name)].filter(Boolean);
        if (!held.includes(name)) stop("Give a username the person holds as `value`");
        if (v.web?.named && held.length === 1) stop("Turn off the public page first");
        return act("Give up username", "username-give-up", { name }, [["Username", handleOf(name)], ["Afterwards", "Someone else could take it"]], { danger: true });
      },
      username_website: () => (v.username.name ? act("Change setting", "username-save", { site: String(value ?? ""), shown: v.username.shown }, [["Website", String(value ?? "") || "None", v.username.site || "None"]]) : stop("They have no username")),
      share_places: () => limit("Direct sharing", "places"),
      share_upload_gb: () => limit("Upload a day", "upload", " GB"),
      others_storage_gb: () => limit("Space for others' posts", "kept", " GB"),
      share_storage_gb: () => limit("Storage", "disk", " GB"),
      other_devices: () => flip("Other devices", v.phonesOn, "phone-switch"),
      remove_device: () => { const one = v.phones.find((p) => lens.ref("d", p.id) === value) ?? stop("Give a device id from my_moonlight as `value`"); return act("Remove device", "phone-remove", { id: one.id }, [["Added", new Date(one.at).toLocaleString()]], { danger: true }); },
      install_update: () => updating("available", "Install update", "update-install"),
      cancel_update: () => updating("installing", "Cancel update", "update-cancel"),
      restart_to_update: () => updating("restart", "Restart Moonlight", "update-restart"),
    }[setting] ?? (() => stop("No such setting")))();
  },
  change_shop({ do: act, product: id, name, description, delivery_time: time, for: who, file: path, options: given = [], order: orderId, tracking }, lens, file) {
    if (!SHOP_DOES.includes(act)) stop("No such action");
    if (act === "mark_sent") {
      const o = lens.order(orderId), track = within(tracking, 200, "Tracking") ?? o.track;
      if (o.side !== "sold") stop("That's something the person bought");
      if (!["paid", "sent"].includes(o.state)) stop(`That order is ${o.state}`);
      if (o.state === "sent" && track === o.track) stop("It's already marked as sent");
      return { card: { title: o.state === "sent" ? "Change tracking" : "Mark as sent", rows: [["Order", o.number], ["Buyer", o.with], ["Items", o.items.map((line) => `${line.count} × ${line.name}`).join(", ")], ...changed("Tracking", o.track, track)] }, steps: [step("order-sent", { id: o.id, track })], held: [o.state, o.track] };
    }
    const own = lens.v.shop?.mine, currency = own?.currency, pay = lens.v.pay;
    if (!pay) stop("Selling needs the person's Stripe key, which they add in Settings");
    const p = act === "add_product" ? null : own.products.find((one) => one.id === id) ?? stop("No such product. Use read_shop for its id");
    if (act === "put_on_sale" || act === "take_off_sale") {
      const on = act === "put_on_sale";
      if (p.on === on) stop(on ? "It's already on sale" : "It isn't on sale");
      return { card: { title: on ? "Put on sale" : "Take off sale", rows: [["Product", p.name], ...(on && !own.live ? [["Shop", "Closed"]] : [])] }, steps: [step("product-on", { id: p.id, on })] };
    }
    const named = within(name, 80, "A name") || p?.name || stop("Give a name"), words = within(description, 1000, "A description") ?? p?.text ?? "", delivery = within(time, 60, "A delivery time") || p?.delivery || stop("Give the delivery time"), reach = who ?? p?.who ?? "anyone";
    if (reach === "subscribers" && !lens.v.canPostToSubscribers) stop("Subscriptions are off. The person turns them on in Settings");
    if (file && !file.alone) stop("Use a JPEG, PNG or WebP photo, or an MP4 video");
    if (file && p?.media.length >= MEDIA_MOST) stop(`A product holds up to ${MEDIA_MOST} photos or videos`);
    const stockSaid = (room) => (room === null ? "Made to order" : `${room} in stock`), said = (o) => `${priceSaid(o.amount, currency)}, ${stockSaid(o.room)}`, options = (p?.options ?? []).filter((o) => !o.gone).map((o) => ({ ...o })), rows = [];
    for (const one of given) {
      const had = one.id === undefined ? (p && options.length === 1 && given.length === 1 && !one.label ? options[0] : null) : options.find((o) => o.id === one.id) ?? stop("No such option. Use read_shop for its id"), was = had && { ...had };
      if (one.stock !== undefined && one.made_to_order) stop("An option has stock or is made to order, not both");
      const next = had ?? { label: "", amount: undefined, room: undefined };
      if (one.label !== undefined) next.label = one.label.trim();
      if (one.price !== undefined) next.amount = priced(one.price, pay);
      if (one.made_to_order) next.room = null; else if (one.stock !== undefined) next.room = one.stock; else if (one.made_to_order === false && next.room === null) stop("Give the stock");
      if (next.amount === undefined) stop("Give each option a price");
      if (next.room === undefined) stop("Give each option its stock, or `made_to_order`");
      if (!had) options.push(next);
      if (was && was.label !== next.label) rows.push(["Option", next.label, was.label || "None"]);
      if (!was || said(was) !== said(next)) rows.push([next.label || "Price", said(next), ...(was ? [said(was)] : [])]);
    }
    if (!options.length) stop("Give the price and stock in `options`");
    if (options.length > 1 && options.some((o) => !o.label)) stop("Name each option");
    const forWhom = { anyone: "Anyone", followers: "Connections and followers", subscribers: "Subscribers" };
    const card = { text: words, rows: [...(p ? [["Product", p.name], ...changed("Name", p.name, named), ...changed("Delivery", p.delivery, delivery), ...changed("Who can buy", forWhom[p.who], forWhom[reach])] : [["Name", named], ["Delivery", delivery], ["Who can buy", forWhom[reach]]]), ...rows, ...(p?.options.some((o) => o.gone) ? [["Removed", p.options.filter((o) => o.gone).map((o) => o.label || "Price").join(", ")]] : []), ...(p || own?.live ? [] : [["Shop", "Closed"]])] };
    if (!p) return { card: { ...card, title: "Add product" }, steps: [step("product-save", { name: named, text: words, delivery, who: reach, media: file ? ["$file"] : [], options: options.map(({ label, amount, room }) => ({ label, amount, room })) })] };
    const reworded = named !== p.name || words !== p.text || delivery !== p.delivery || reach !== p.who || Boolean(file), stocked = options.filter((o) => { const old = p.options.find((one) => one.id === o.id); return old && old.room !== o.room; }), repriced = options.some((o) => { const old = p.options.find((one) => one.id === o.id); return !old || old.amount !== o.amount || old.label !== o.label; });
    if (!reworded && !repriced && !stocked.length) stop("That changes nothing");
    if (!reworded && !repriced) return { card: { title: "Change stock", rows: [["Product", p.name], ...rows] }, steps: [step("product-stock", { items: stocked.map(({ id: one, room }) => ({ id: one, room })) })] };
    return { card: { ...card, title: "Change product", ...(words !== p.text && { was: p.text }) }, steps: [step("product-save", { id: p.id, name: named, text: words, delivery, who: reach, media: [...p.media.map((m) => m.id), ...(file ? ["$file"] : [])], options: options.map(({ id: one, label, amount, room }) => ({ ...(one && { id: one }), label, amount, ...((!one || stocked.some((o) => o.id === one)) && { room }) })) })] };
  },
  payment_link({ person, for: what, post, amount, note }, lens) {
    const x = lens.find(person, ["contact", "following"]), { key, one: p } = x, to = face(x);
    if (!p.online) stop(`${x.name} is offline, so there's no link yet`);
    if (what === "post") {
      const y = lens.findPost(post);
      if (y.who?.key !== key || !y.p.locked) stop("That post isn't on sale from them");
      if (!y.p.price) stop("That post is for subscribers");
      return { card: { title: "Get payment link", to, rows: [["Post", y.p.title || "Untitled"], ["Price", priceSaid(y.p.price.amount, y.p.price.currency)]] }, steps: [step("unlock", { key, post: y.p.id })] };
    }
    if (what === "tip") {
      if (!p.tips) stop("They aren't taking tips");
      const price = priced(amount, p.tips), words = within(note, 200, "A note") ?? "";
      return { card: { title: "Get payment link", to, text: words, rows: [["Tip", priceSaid(price, p.tips.currency)]] }, steps: [step("tip", { key, amount: price, note: words })] };
    }
    if (!p.monthly) stop("They aren't taking subscribers");
    return { card: { title: "Get payment link", to, rows: [["Subscription", `${priceSaid(p.monthly.amount, p.monthly.currency)} a month`]] }, steps: [step("subscribe", { key })] };
  },
  open_file(args, lens) {
    const m = lens.file(args), rows = [["File", m.name ?? (m.type.startsWith("video/") ? "Video" : "Photo")], ["From", m.from === "me" ? "You" : m.from]];
    if (m.have) return { card: { title: "Save to Downloads", rows }, steps: [step("save-file", { at: m.at, name: m.name ?? null, type: m.type })] };
    if (!m.message && m.asked) stop("It's downloading");
    if (!m.message && m.press) return { card: { title: "Get file from them", rows }, steps: [step("post-get", { ...m.at })] };
    if (!m.message) stop("It hasn't arrived yet. Try again when they're online");
    return { card: { title: "Get file from them", rows }, steps: [step("file-get", { key: m.key, id: m.message.id })] };
  },
};

export function plan(tool, args, lens, file) {
  const { card, steps, free = false, held = null } = makers[tool](args, lens, file);
  return { card: JSON.parse(JSON.stringify({ rows: [], ...card })), steps: JSON.parse(JSON.stringify(steps)), free, held };
}
export const takesFile = (tool, args) => args.file ?? args.photo ?? args.background;
