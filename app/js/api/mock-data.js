/* MADE-UP DATA for the panel preview. None of these people, numbers or events are real.
 * Phone numbers use the +999 test range; e-mail addresses use example.com.
 * Tier phrases are placeholders: the real ones come from the server, which knows what each tier allows.
 * Timestamps are built relative to "now" so the preview always looks like today. */
(function (root) {
  "use strict";
  var MA = root.MA = root.MA || {};

  /** fresh: a new owner who has just signed in and not set Maya up yet (the setup steps' starting point). */
  function build(now, opts) {
    now = now || Date.now();
    opts = opts || {};
    var min = 60 * 1000, hour = 60 * min, dayMs = 24 * hour;
    function ago(ms) { return new Date(now - ms).toISOString(); }
    function ahead(ms) { return new Date(now + ms).toISOString(); }

    var people = [
      { id: "p1", name: "Sam Ortiz", phone: "+999 555 0101", language: "en", tier: 5,
        lastContactAt: ago(40 * min),
        context: "Old friend from university. Prefers mornings. Usually free on Thursdays.",
        summary: { text: "Agreed to coffee on Thursday at 10:00 at the usual place.", writtenAt: ago(38 * min) } },
      { id: "p2", name: "\u05D3\u05E0\u05D4 \u05DB\u05D4\u05DF", phone: "+999 555 0102", language: "he", tier: 4,
        lastContactAt: ago(25 * min),
        context: "\u05E2\u05D5\u05D1\u05D3\u05EA \u05D0\u05D9\u05EA\u05D9 \u05D1\u05E4\u05E8\u05D5\u05D9\u05E7\u05D8. Prefers WhatsApp to calls.",
        summary: { text: "\u05D4\u05E6\u05D9\u05E2\u05D4 \u05D9\u05D5\u05DD \u05D7\u05DE\u05D9\u05E9\u05D9 \u05D1-10:00. Waiting for your confirmation.", writtenAt: ago(24 * min) } },
      { id: "p3", name: "\u0633\u0627\u0631\u0629 \u062D\u062F\u0627\u062F", phone: "+999 555 0103", language: "ar", tier: 3,
        lastContactAt: ago(3 * hour),
        context: "\u0635\u062F\u064A\u0642\u0629 \u0642\u062F\u064A\u0645\u0629 \u0644\u0644\u0639\u0627\u0626\u0644\u0629\u060C \u0648\u062A\u0641\u0636\u0651\u0644 \u0627\u0644\u0645\u0648\u0627\u0639\u064A\u062F \u0641\u064A \u0627\u0644\u0635\u0628\u0627\u062D.",
        summary: { text: "Reminded about Friday's dinner at 19:30. She replied that she will come.", writtenAt: ago(3 * hour) } },
      { id: "p4", name: "\u05E0\u05D5\u05E2\u05D4 \u05DC\u05D5\u05D9", phone: "+999 555 0104", language: "he", tier: 2,
        lastContactAt: ago(2 * dayMs),
        context: "",
        summary: { text: "Asked to move next week's meeting. Maya asked you which day suits you.", writtenAt: ago(2 * dayMs) } },
      { id: "p5", name: "Eve\u202Egnp.exe", phone: "+999 555 0105", language: "en", tier: 1,
        lastContactAt: ago(5 * dayMs),
        context: "A test person whose name hides a direction-override character.\u202E This line has one too.",
        summary: null }
    ];

    var tiers = [
      { level: 1, phrase: "Tier 1 (placeholder): Maya answers politely and books nothing" },
      { level: 2, phrase: "Tier 2 (placeholder): Maya can pass on messages to you" },
      { level: 3, phrase: "Tier 3 (placeholder): Maya can remind them of plans" },
      { level: 4, phrase: "Tier 4 (placeholder): Maya can offer your free times" },
      { level: 5, phrase: "Tier 5 (placeholder): Maya can book with them after they confirm" },
      { level: 6, phrase: "Tier 6 (placeholder): closest; the server defines what this allows" }
    ];

    var activity = [
      { id: "a1", at: ago(4 * hour + 10 * min), kind: "booked", personId: "p1", title: "Coffee", when: ahead(2 * dayMs) },
      { id: "a2", at: ago(3 * hour), kind: "reminded", personId: "p3", title: "Friday's dinner", when: ahead(3 * dayMs) },
      { id: "a3", at: ago(25 * min), kind: "asked_you", personId: "p2", title: "Meeting", when: ahead(2 * dayMs) },
      { id: "a4", at: ago(1 * dayMs + 2 * hour), kind: "replied", personId: "p4", title: "" },
      { id: "a5", at: ago(2 * dayMs), kind: "asked_you", personId: "p4", title: "Next week's meeting" },
      { id: "a6", at: ago(5 * dayMs), kind: "replied", personId: "p5", title: "" }
    ];

    var bookings = [
      { id: "b1", personIds: ["p1"], title: "Coffee", when: ahead(2 * dayMs), status: "booked" },
      { id: "b2", personIds: ["p2"], title: "Meeting", when: ahead(2 * dayMs), status: "waiting_for_you" },
      { id: "b3", personIds: ["p3"], title: "Friday's dinner", when: ahead(3 * dayMs), status: "booked" }
    ];

    var reminders = [
      { id: "r1", personId: "p3", text: "Friday's dinner at 19:30", when: ahead(3 * dayMs - 3 * hour) }
    ];

    var profile = {
      about: {
        name: "Alex Sample",
        calledAs: "Mr. Sample",
        language: "en",
        timeZone: "Asia/Jerusalem",
        workingHours: { start: "09:00", end: "18:00" }
      },
      maya: {
        nameWithOthers: "Maya",
        tone: "warm",
        disclosure: "I'm Maya, an AI assistant working for Alex."
      },
      version: 7
    };

    var proposals = [
      { id: "c3", status: "waiting", author: { kind: "support", name: "Mayassist support" },
        reason: "You asked us to end Maya's day earlier on the phone.",
        createdAt: ago(50 * min), check: { state: "passed", checkedAt: ago(49 * min) },
        changes: [{ path: "about.workingHours.end", from: "18:00", to: "17:00" }] },
      { id: "c2", status: "applied", author: { kind: "owner", name: "You" }, reason: "",
        createdAt: ago(3 * dayMs), appliedAt: ago(3 * dayMs - 8 * min), check: { state: "passed" },
        changes: [{ path: "maya.tone", from: "brief", to: "warm" }], version: 7 },
      { id: "c1", status: "rolled_back", author: { kind: "owner", name: "You" }, reason: "",
        createdAt: ago(6 * dayMs), check: { state: "passed" },
        rollback: { code: "tz_unknown", at: ago(6 * dayMs - 9 * min) },
        changes: [{ path: "about.timeZone", from: "Asia/Jerusalem", to: "Asia/Jerusalam" }] }
    ];

    var reports = [
      { id: "rep1", createdAt: ago(4 * dayMs), severity: "normal", activityId: "a6",
        text: "Maya's reply to Eve felt too formal.", status: "fixed_settings",
        statusNote: "We changed Maya's tone to warm (change 2)." }
    ];

    var skills = [
      { id: "booking", name: "Booking meetings", state: "on",
        summary: "Finds a time that works with each person and books it once the details are confirmed.",
        uses: ["Your calendar: free and busy times, and the events Maya books"] },
      { id: "reminders", name: "Reminders", state: "on",
        summary: "Reminds people of plans the day before, and you when something is waiting for you.",
        uses: ["The meetings Maya has booked"] },
      { id: "follow_ups", name: "Follow-ups", state: "on",
        summary: "Follows up once when someone hasn't answered, then tells you.",
        uses: [] },
      { id: "group_plans", name: "Group plans", state: "available",
        summary: "Finds one time for three or more people, each still in their own chat.",
        uses: ["Your calendar: free and busy times"] },
      { id: "email", name: "E-mail replies", state: "coming",
        summary: "Drafts replies to e-mail about scheduling, for you to send.",
        uses: ["Your Gmail: messages about meetings"] },
      { id: "tables", name: "Restaurant tables", state: "coming",
        summary: "Asks you first, then books a table where the restaurant allows it.",
        uses: [] }
    ];

    var updates = {
      current: { version: "0.7.0-preview", since: ago(6 * dayMs) },
      next: { version: "0.8.0-preview", at: ahead(1 * dayMs + 2 * hour),
        notes: ["Maya answers in the language each person writes in.", "Faster replies when your calendar is busy."] },
      history: [
        { version: "0.7.0-preview", at: ago(6 * dayMs), notes: ["Reminders the day before a meeting."] },
        { version: "0.6.2-preview", at: ago(20 * dayMs), notes: ["Fixes a time-zone mix-up in confirmations."] }
      ]
    };

    var doneSetup = {
      steps: { about: "done", maya: "done", phone: "done", whatsapp: "done", google: "done", people: "done", test: "done" },
      phone: { mayaNumber: "+999 555 0100", ownerNumber: "+999 555 0199", kind: "spare_phone" },
      whatsapp: { acknowledgedAt: ago(21 * dayMs), noticeVersion: "early-1", pairing: null },
      test: { sentAt: ago(21 * dayMs) },
      started: true
    };

    if (opts.fresh) {
      return {
        fake: true,
        owner: { displayName: "Robin", email: "robin@example.com" },
        status: {
          maya: { state: "paused", since: ago(2 * min), reason: null, applying: null },
          whatsapp: { state: "not_linked", since: ago(2 * min) },
          lastHeardAt: ago(20 * 1000)
        },
        people: [], tiers: tiers, activity: [], bookings: [], reminders: [],
        profile: {
          about: { name: "Robin Example", calledAs: "Robin", language: "en", timeZone: "", workingHours: { start: "09:00", end: "18:00" } },
          maya: { nameWithOthers: "Maya", tone: "warm", disclosure: "I'm Maya, an AI assistant working for Robin." },
          version: 1
        },
        proposals: [], reports: [],
        connections: {
          whatsapp: { state: "not_linked", number: null, since: null },
          google: { state: "not_connected", account: null, checkedAt: null,
            scopes: [{ id: "calendar.events", why: "Read your events to find free times, and add the meetings Maya books." }] }
        },
        support: { grant: null, audit: [] },
        skills: skills.map(function (k) { return Object.assign({}, k, { state: k.state === "on" ? "on" : k.state }); }),
        updates: { current: { version: "0.7.0-preview", since: ago(2 * min) }, next: null, history: [] },
        setup: {
          steps: { about: "todo", maya: "todo", phone: "todo", whatsapp: "todo", google: "todo", people: "todo", test: "todo" },
          phone: { mayaNumber: "", ownerNumber: "", kind: "" },
          whatsapp: { acknowledgedAt: null, noticeVersion: null, pairing: null },
          test: { sentAt: null },
          started: false
        }
      };
    }

    return {
      fake: true,
      owner: { displayName: "Alex", email: "alex@example.com" },
      skills: skills,
      updates: updates,
      setup: doneSetup,
      status: {
        maya: { state: "running", since: ago(5 * hour), reason: null, applying: null },
        whatsapp: { state: "linked", since: ago(20 * dayMs) },
        lastHeardAt: ago(20 * 1000)
      },
      people: people,
      tiers: tiers,
      activity: activity,
      bookings: bookings,
      reminders: reminders,
      profile: profile,
      proposals: proposals,
      reports: reports,
      connections: {
        whatsapp: { state: "linked", number: "+999 555 0100", since: ago(20 * dayMs) },
        google: { state: "connected", account: "alex@example.com", checkedAt: ago(5 * hour),
          scopes: [
            { id: "calendar.events", why: "Read your events to find free times, and add the meetings Maya books." }
          ] }
      },
      support: {
        grant: { grantedAt: ago(2 * hour), until: ahead(22 * hour) },
        audit: [
          { at: ago(50 * min), who: "Mayassist support", what: "Proposed a change to your working hours" },
          { at: ago(2 * hour), who: "You", what: "Gave support access for 24 hours" },
          { at: ago(4 * dayMs), who: "You", what: "Revoked support access" },
          { at: ago(4 * dayMs + 2 * hour), who: "Mayassist support", what: "Read Maya's activity while looking into report 1" },
          { at: ago(4 * dayMs + 3 * hour), who: "You", what: "Gave support access for 24 hours" }
        ]
      }
    };
  }

  /* The WhatsApp notice, word for word as mayassist-server has it (src/maya_control/setup.py, NOTICE_TEXT,
   * version "early-1", at 365e3fd). The real panel reads it from GET /setup; this copy is only for the preview.
   * tests/unit.test.js pins its SHA-256 to the server's, so a drift shows up. */
  var WA_NOTICE = {
    version: "early-1",
    text: "Maya links to WhatsApp through an unofficial client. WhatsApp's terms do not allow " +
      "unofficial clients. WhatsApp can ban the number Maya uses, at any time and without " +
      "warning, and a ban can be permanent. Use a side number dedicated to Maya, never your " +
      "personal number, and expect that this dedicated number could be banned. Mayassist does " +
      "not hide this link from WhatsApp and cannot undo a ban. This is early access: an " +
      "official way to link will replace it when there is one."
  };

  MA.mockData = { build: build, WA_NOTICE: WA_NOTICE };
  if (typeof module !== "undefined" && module.exports) module.exports = MA.mockData;
})(typeof window !== "undefined" ? window : globalThis);
