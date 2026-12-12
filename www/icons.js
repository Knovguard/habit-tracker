/* Icon catalogue (grouped by theme, searchable by English words) and the picker used by both editors. */
const ICON_THEMES = {
  study: ["Study", "📚:books study read library|📖:open book read reading|📓:notebook book notes journal|📕:red book textbook closed|📗:green book textbook|📘:blue book textbook|📙:orange book textbook|📔:decorated notebook book diary|🔖:bookmark book|✍️:writing hand write handwriting|📝:memo note write exam test|✏️:pencil write draw|🖊️:pen write|🧠:brain memory think mind focus|💻:laptop computer code work pc|🖥️:desktop computer screen monitor|⌨️:keyboard typing type|🎯:target goal aim focus dart|🎓:graduation cap school university degree class|🏫:school class lecture|🧮:abacus math count|📐:ruler triangle geometry math|📊:bar chart statistics data|📈:chart growth progress|🔬:microscope lab science research histology|🧬:dna genetics biology|🧪:test tube lab experiment chemistry|⚗️:alembic chemistry|🔭:telescope astronomy|🗣️:speaking talk language speak oral|🔤:letters alphabet language|🌍:globe world geography language|📅:calendar date schedule plan|⏰:alarm clock wake time|⏳:hourglass time timer|💡:light bulb idea"],
  sport: ["Sport", "💪:muscle strength gym workout arm exercise|🏋️:weight lifting gym barbell workout|🏃:running run jog cardio|🚶:walking walk steps|🧘:meditation yoga stretch stretching calm|🤸:cartwheel gymnastics stretch mobility|🚴:cycling bike bicycle|🏊:swimming swim pool|⚽:football soccer ball|🏀:basketball ball|🎾:tennis racket|🏐:volleyball|🏓:ping pong table tennis|🏸:badminton|🥊:boxing glove fight|🥋:martial arts karate judo|🧗:climbing climb|⛰️:mountain hike hiking|🥾:hiking boot hike walk|⛹️:ball player sport|🤾:handball|🏄:surfing surf|⛷️:ski skiing|🏂:snowboard|🛹:skateboard skate|⛸️:ice skate|🏇:horse riding|🏌️:golf|🏹:archery bow|🎳:bowling|👟:shoe sneaker run steps|🏆:trophy win|🥇:medal first win|⏱️:stopwatch timer time"],
  health: ["Health", "💊:pill medicine medication vitamin drug|💧:water drop drink hydrate|🥤:cup drink straw water|🪥:toothbrush teeth brush dental|🦷:tooth teeth dentist|😴:sleep sleeping rest nap|🛏️:bed sleep make bed|🌅:sunrise morning wake early|🌙:moon night sleep evening|☀️:sun sunlight morning outside|🚿:shower wash bath|🛁:bath bathtub|🧼:soap wash hands clean|🧴:lotion cream skincare sunscreen bottle|🪒:razor shave|💇:haircut hair|💅:nails manicure|👓:glasses eyes|👁️:eye vision sight|👂:ear hearing|🩺:stethoscope doctor medical clinic|🏥:hospital clinic doctor|💉:syringe injection vaccine|🩹:bandage plaster wound|🌡️:thermometer temperature fever|⚖️:scale balance weigh|❤️:heart love health|🫀:anatomical heart cardiology|🫁:lungs breathe breathing|🦴:bone skeleton|🚭:no smoking quit cigarette|📵:no phone screen time digital detox|🙅:no stop avoid refuse"],
  home: ["Home", "🧹:broom clean sweep cleaning|🧽:sponge clean scrub dishes|🧺:laundry basket washing clothes clean|🧼:soap clean wash|🪣:bucket mop clean|🗑️:trash bin garbage rubbish|🧻:toilet paper roll|🍽️:plate dishes table meal|🍳:cooking cook egg pan|🔧:wrench repair fix tool|🔨:hammer repair build tool|🪛:screwdriver repair tool|🧰:toolbox repair tools|🔑:key keys lock|🏠:house home|🛋️:sofa couch living room|🚪:door|🪟:window|👕:shirt clothes laundry|👔:tie shirt iron work|👗:dress clothes|🧦:socks clothes|🧵:thread sewing sew|🪴:potted plant water plants|🐈:cat pet feed|🐕:dog pet walk|🐟:fish pet aquarium|🔌:plug charge electricity|🔋:battery charge"],
  mind: ["Mind and hobbies", "🙏:pray prayer thanks gratitude|📿:prayer beads rosary tasbih|🕌:mosque prayer|⛪:church|🕍:synagogue|✨:sparkles special new|🕯️:candle calm|😊:smile happy mood|🤝:handshake help meet|🎸:guitar music practice instrument|🎹:piano keyboard music|🎻:violin music|🥁:drum music|🎺:trumpet music|🎤:microphone sing singing|🎧:headphones music listen podcast|🎵:music note song|🎨:art paint painting draw palette|🖌️:brush paint|📷:camera photo photography|🎬:film movie video|📺:television tv series|🎮:video game gaming controller play|♟️:chess|🧩:puzzle|🎲:dice board game|🃏:cards joker|🧶:yarn knitting knit|📰:newspaper news"],
  food: ["Food and drink", "🥗:salad healthy diet vegetables|🍎:apple fruit|🍌:banana fruit|🍓:strawberry fruit|🍊:orange fruit|🥑:avocado|🥦:broccoli vegetable|🥕:carrot vegetable|🥚:egg protein|🍗:chicken meat protein|🥩:meat steak protein|🐟:fish omega|🥛:milk glass|🍞:bread|🥣:bowl breakfast cereal soup|🍲:pot stew meal cook|🍱:lunch box meal prep|🥜:nuts peanut snack|☕:coffee tea cup hot|🍵:green tea|🧃:juice box|🍺:beer alcohol|🍷:wine alcohol|🍫:chocolate sweets sugar|🍭:candy sugar sweets|🍔:burger fast food|🍕:pizza fast food"],
  admin: ["Admin and money", "📄:document paper file form|📃:page document|📋:clipboard list checklist|✅:check done tick|📞:phone call telephone|📱:mobile phone smartphone|✉️:envelope mail letter|📧:email mail|📮:postbox post send|💳:card credit pay payment bank|💰:money bag save savings|💵:cash money banknote dollar|🪙:coin money|🧾:receipt bill invoice|🏦:bank|📑:tabs documents|🗂️:folders files organise|📁:folder file|📎:paperclip attach|✂️:scissors cut|🖨️:printer print|🛂:passport control visa|🆔:id card identity license|⚖️:law justice|🔒:lock security password|💼:briefcase work job office"],
  errands: ["Errands", "🛒:shopping cart groceries shop buy|🛍️:shopping bags shop buy|📦:package parcel box delivery|🎁:gift present birthday|🏪:store shop|🏬:mall shop|⛽:fuel gas petrol|🚗:car drive|🔧:wrench car repair service|💈:barber haircut|👞:shoes|👜:bag handbag|🎒:backpack bag school pack|☂️:umbrella rain|💐:flowers bouquet|🧸:teddy toy child"],
  travel: ["Travel", "✈️:plane flight travel airport|🧳:luggage suitcase pack travel|🚆:train|🚌:bus|🚕:taxi cab|🚇:metro subway|🛵:scooter moped|🚲:bicycle bike|⛴️:ferry boat ship|🗺️:map trip|🧭:compass direction|🏨:hotel|🏖️:beach holiday vacation|🏕️:camping tent|🎫:ticket|📍:pin location place"],
  people: ["People and events", "👨‍👩‍👧:family parents|👥:people friends group meet|👶:baby child|👵:grandmother grandma visit|👴:grandfather grandpa visit|💬:chat message text talk|💌:love letter|🎂:birthday cake|🎉:party celebrate event|🥳:celebration party|💍:ring wedding|🌹:rose flower love|🌿:herb plant nature|🌳:tree nature park outside|⭐:star favourite|🔥:fire streak"],
};
const ICON_ORDER = {
  habit: ["study", "sport", "health", "home", "mind", "food", "admin", "errands", "travel", "people"],
  task: ["admin", "errands", "study", "home", "health", "people", "travel", "food", "mind", "sport"],
};
const ICON_LIST = {};                       // theme -> [{ic, words}]
for (const [id, [, text]] of Object.entries(ICON_THEMES)) {
  ICON_LIST[id] = text.split("|").map((x) => { const [ic, words] = x.split(":"); return { ic, words: words.split(" ") }; });
}

/** Icons whose English words start with every word typed. Whole-word matches come first. */
function searchIcons(query, kind) {
  const q = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const seen = new Map();
  for (const theme of ICON_ORDER[kind]) {
    const group = ICON_THEMES[theme][0].toLowerCase().split(" ").filter((w) => w !== "and");   // "sport" finds all sport icons
    for (const { ic, words } of ICON_LIST[theme]) {
      if (!q.every((t) => words.concat(group).some((w) => w.startsWith(t)))) continue;
      const score = q.filter((t) => words.includes(t) || words.includes(t + "s")).length;
      if (!seen.has(ic) || seen.get(ic) < score) seen.set(ic, score);
    }
  }
  return [...seen.keys()].sort((a, b) => seen.get(b) - seen.get(a));
}

/** A fixed-height picker: scroll through the themes, or tap the magnifier and type.
 *  p = prefix of the elements ("f" habit editor, "t" task editor). */
function makeIconPicker(p, kind, onPick) {
  const el = (s) => document.getElementById(`${p}-${s}`);
  const box = el("icons"), input = el("iq"), pill = el("ipill"), glass = el("iglass");
  let current = "";
  const button = (ic) => `<button type="button" data-ic="${ic}"${ic === current ? ' class="on" aria-pressed="true"' : ""}>${ic}</button>`;
  const grid = (list) => `<div class="icons">${list.map(button).join("")}</div>`;
  function draw() {
    if (!pill.hidden && input.value.trim()) {
      const found = searchIcons(input.value, kind);
      box.innerHTML = found.length ? grid(found) : `<div class="inone">No icon for that word.</div>`;
      return;
    }
    const known = ICON_ORDER[kind].some((t) => ICON_LIST[t].some((x) => x.ic === current));
    box.innerHTML = (current && !known ? grid([current]) : "")
      + ICON_ORDER[kind].map((t) => `<div class="icat">${ICON_THEMES[t][0]}</div>${grid(ICON_LIST[t].map((x) => x.ic))}`).join("");
  }
  /** Bring the chosen icon into view without scrolling the sheet itself. */
  function reveal() {
    const on = box.querySelector("button.on");
    if (!on) { box.scrollTop = 0; return; }
    const y = on.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTop = y > box.clientHeight - on.offsetHeight ? y - 24 : 0;
  }
  function search(open) {
    pill.hidden = !open; glass.hidden = open; input.value = "";
    draw();
    if (open) { box.scrollTop = 0; input.focus(); } else reveal();
  }
  glass.onclick = () => search(true);
  el("iclose").onclick = () => search(false);
  input.addEventListener("input", () => { draw(); box.scrollTop = 0; });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ic]");
    if (!b) return;
    current = b.dataset.ic;
    onPick(current);
    box.querySelectorAll("button").forEach((x) => { const on = x.dataset.ic === current; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); });
  });
  return {
    /** Call once the sheet is visible. */
    open(ic) { current = ic; pill.hidden = true; glass.hidden = false; input.value = ""; draw(); reveal(); },
  };
}
