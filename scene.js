(() => {
  "use strict";
  const { el, keys, read, write, node, button, sizes, poolHref, parsePool, params, consumeHash, dieSelect } = CortexSuite;
  const fresh = () => ({ name:"", notes:"", round:1, current:null, acted:[], people:[], conditions:[], pending:0 });
  let state = { ...fresh(), ...read(keys.scene, {}) };
  const mark = () => ({ label:"", die:6 });
  const uuid = () => crypto.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
  const person = (name="", pool="", sheetId=null) => ({ id:uuid(), name, pool, sheetId, side:"НПС", conditions:[] });
  let targetId = "";
  const announce = message => { el("scene-status").textContent = message; };
  const save = () => {
    if (!write(keys.scene,state)) announce("Не удалось сохранить сцену в браузере.");
  };

  function active() { return state.people.find(item => item.id === state.current); }
  function reconcile() {
    state.acted = state.acted.filter(id => state.people.some(person => person.id === id));
    if (!state.people.length) { state.current = null; return; }
    if (active() && !state.acted.includes(state.current)) return;
    let next = state.people.find(item => !state.acted.includes(item.id));
    if (!next) {
      state.acted = [];
      state.round++;
      next = state.people[0];
    }
    state.current = next.id;
  }

  function removeParticipant(item) {
    if (!confirm("Убрать участника из сцены?")) return;
    state.people = state.people.filter(other => other.id !== item.id);
    reconcile();
    save();
    render();
    el("add-person").focus({preventScroll:true});
  }

  function addCondition(collection) {
    if (collection.length >= 40) { announce("В этом списке может быть до 40 черт."); return; }
    collection.push(mark());
    save();
    render();
  }

  function conditionRow(item, collection, index) {
    const row = node("div", "", "condition");
    const name = node("input");
    name.maxLength = 100;
    name.value = item.label;
    name.placeholder = "Преимущество, стресс или осложнение";
    name.setAttribute("aria-label", "Черта " + (index + 1));
    name.addEventListener("input", () => { item.label = name.value; save(); });
    const die = dieSelect(item.die);
    die.setAttribute("aria-label", "Кубик черты " + (index + 1));
    die.addEventListener("change", () => { item.die = Number(die.value); save(); });
    const remove = button("×", () => {
      collection.splice(collection.indexOf(item),1);
      save();
      render();
    });
    remove.setAttribute("aria-label","Убрать черту " + (index + 1));
    row.append(name, die, remove);
    return row;
  }

  function displayName(item) {
    return item.name.trim() || "Участник " + (state.people.indexOf(item) + 1);
  }

  function participant(item, index) {
    const card = node("article", "", "participant");
    card.setAttribute("aria-label", "Участник " + (index + 1));
    card.classList.toggle("active", item.id === state.current);
    const head = node("div", "", "participant-head");
    const name = node("input");
    name.value = item.name; name.maxLength = 100; name.placeholder = "Имя";
    name.setAttribute("aria-label", "Имя участника " + (index + 1));
    name.addEventListener("input", () => { item.name = name.value; save(); renderTurn(); renderIncoming(); });
    const side = node("select");
    for (const role of ["Герой","Союзник","Противник","НПС"]) side.add(new Option(role,role));
    side.value = item.side;
    side.setAttribute("aria-label", "Роль участника " + (index + 1));
    side.addEventListener("change", () => { item.side = side.value; save(); });
    const remove = button("×", () => removeParticipant(item));
    remove.setAttribute("aria-label", "Убрать участника " + (index + 1));
    head.append(name, side, remove);

    const poolLabel = node("label", "Пул · например, 2d8 + d6", "field");
    const pool = node("input");
    pool.maxLength = 180; pool.value = item.pool;
    poolLabel.append(pool);
    const throwLink = node("a", "В бросатор", "button");
    const syncPool = () => {
      const dice = parsePool(pool.value);
      pool.setCustomValidity(dice === null ? "Укажи кубики d4–d12, не больше 30." : "");
      throwLink.setAttribute("aria-disabled", String(!dice?.length));
      if (dice?.length) throwLink.href = poolHref(dice,"scene");
      else throwLink.removeAttribute("href");
    };
    pool.addEventListener("input", () => { item.pool = pool.value; syncPool(); save(); });
    syncPool();
    const actions = node("div", "", "row");
    const tookTurn = state.acted.includes(item.id);
    const turn = button(tookTurn ? "Ходил" : item.id === state.current ? "Сейчас ходит" : "Назначить ход", () => {
      state.current = item.id;
      save();
      render();
      el("next-turn").focus({preventScroll:true});
    });
    turn.disabled = tookTurn || item.id === state.current;
    actions.append(turn, throwLink, button("＋ Состояние", () => addCondition(item.conditions)));
    card.append(head, poolLabel, actions, ...item.conditions.map((value, i) => conditionRow(value,item.conditions,i)));
    return card;
  }

  function renderTurn() {
    el("scene-round").textContent = "Раунд " + state.round;
    el("turn-description").textContent = active() ? "Сейчас ходит: " + displayName(active()) : "Добавь участников, чтобы начать.";
    el("next-turn").disabled = !active();
  }

  function renderIncoming() {
    el("incoming").hidden = !sizes.includes(state.pending);
    if (el("incoming").hidden) return;
    el("incoming-title").textContent = "Эффект из бросатора · d" + state.pending;
    const selector = el("effect-target");
    const options = [new Option("На всю сцену",""), ...state.people.map(item => new Option(displayName(item),item.id))];
    selector.replaceChildren(...options);
    if (options.some(option => option.value === targetId)) selector.value = targetId;
    else targetId = "";
  }

  function render() {
    el("scene-name").value = state.name;
    el("scene-notes").value = state.notes;
    renderTurn();
    renderIncoming();
    el("participants").replaceChildren(...(state.people.length ? state.people.map(participant) : [node("p","Добавь персонажа или НПС.","empty")]));
    el("scene-conditions").replaceChildren(...(state.conditions.length ? state.conditions.map((item,i) => conditionRow(item,state.conditions,i)) :
      [node("p","Здесь можно записать укрытие, толпу, темноту и другие общие черты.","empty")]));
  }

  el("scene-name").addEventListener("input", event => { state.name = event.target.value; save(); });
  el("scene-notes").addEventListener("input", event => { state.notes = event.target.value; save(); });
  el("next-turn").addEventListener("click", () => {
    if (!active()) return;
    const index = state.people.findIndex(item => item.id === state.current);
    state.acted.push(state.current);
    const ordered = [...state.people.slice(index+1), ...state.people.slice(0,index)];
    state.current = ordered.find(item => !state.acted.includes(item.id))?.id ?? null;
    reconcile();
    save();
    render();
  });
  el("add-person").addEventListener("click", () => {
    if (state.people.length >= 40) { announce("В сцене может быть до 40 участников."); return; }
    state.people.push(person());
    reconcile();
    save();
    render();
    el("participants").lastElementChild.querySelector("input").focus();
  });
  el("add-condition").addEventListener("click", () => addCondition(state.conditions));
  el("reset-scene").addEventListener("click", () => {
    if (!confirm("Очистить участников, заметки и черты текущей сцены?")) return;
    state = fresh(); targetId = ""; el("effect-label").value = "";
    save();
    render();
  });
  el("effect-target").addEventListener("change", event => { targetId = event.target.value; });
  el("dismiss-effect").addEventListener("click", () => { state.pending = 0; el("effect-label").value = ""; save(); renderIncoming(); });
  el("apply-effect").addEventListener("click", () => {
    if (!sizes.includes(state.pending)) return;
    const collection = state.people.find(item => item.id === targetId)?.conditions ?? state.conditions;
    if (collection.length >= 40) { announce("Для этого участника уже записано 40 последствий."); return; }
    const label = el("effect-label").value.trim() || "Эффект броска";
    collection.push({ label, die:state.pending });
    state.pending = 0;
    el("effect-label").value = "";
    save();
    render();
    announce("Записано: " + label);
  });

  function acceptTransfer() {
    const transfer = params();
    if (transfer.has("sheet")) {
      const id = transfer.get("sheet");
      const sheet = read(keys.sheet, {}).sheets?.find(item => item.id === id);
      if (!sheet) announce("Лист не найден в этом браузере.");
      else if (state.people.some(item => item.sheetId === id)) announce("Этот персонаж уже есть в сцене.");
      else if (state.people.length >= 40) announce("В сцене уже 40 участников.");
      else {
        const dice = sheet.traits.filter(item => item.picked && sizes.includes(item.size)).map(item => "d" + item.size);
        const actor = person(sheet.name.trim() || "Персонаж",dice.join(" + "),id);
        actor.side = "Герой";
        if (sizes.includes(sheet.wounds)) actor.conditions.push({label:"Ранения",die:sheet.wounds});
        if (sizes.includes(sheet.strain)) actor.conditions.push({label:"Истощение",die:sheet.strain});
        state.people.push(actor);
        announce("В сцене: " + actor.name);
      }
    }
    if (transfer.has("effect")) {
      const incoming = Number(transfer.get("effect"));
      if (sizes.includes(incoming)) state.pending = incoming;
    }
    if (transfer.has("effect") || transfer.has("sheet")) consumeHash();
    reconcile();
    save();
    render();
  }
  window.addEventListener("hashchange", acceptTransfer);
  acceptTransfer();
})();
