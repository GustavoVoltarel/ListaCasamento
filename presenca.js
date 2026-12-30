'use strict';
(function () {
  const app = window.WeddingApp;
  const byId = id => document.getElementById(id);
  const form = byId('rsvpForm');
  const extraList = byId('additionalGuests');
  const addButton = byId('addGuestButton');
  const submit = byId('submitRsvp');
  const feedback = byId('rsvpFeedback');
  const countLabel = byId('guestCountLabel');
  const setup = byId('rsvpSetup');
  const title = byId('rsvpFormTitle');
  const explainer = document.querySelector('.rsvp-explainer');
  const maxAdditional = 10;
  let db = null;
  let state = 'loading';

  function closeForm() {
    // Uma resposta em trânsito deve prevalecer sobre a virada do relógio local.
    if (state === 'finished' || state === 'sending' || state === 'closed') return;
    state = 'closed';
    form.hidden = true;
    setup.hidden = true;
    byId('rsvpClosed').hidden = false;
    title.textContent = 'Confirmações encerradas';
    explainer.hidden = true;
    document.querySelector('.rsvp-intro h1').textContent = 'Confirmação de presença';
    document.querySelector('.rsvp-intro p').hidden = true;
    document.querySelector('.rsvp-deadline').hidden = true;
  }

  function canEdit() {
    if (app.rsvpClosed()) closeForm();
    return state === 'editing';
  }

  function setFeedback(message, error = false) {
    feedback.textContent = message;
    feedback.classList.toggle('error-text', error);
    feedback.classList.toggle('success-text', !!message && !error);
    if (message) feedback.focus();
  }

  function updateControls() {
    const rows = [...extraList.children];
    const n = rows.length + 1;
    const locked = state !== 'editing';
    const finished = state === 'finished';
    form.querySelectorAll('input, button').forEach(control => { control.disabled = locked; });
    rows.forEach((row, i) => {
      const label = row.querySelector('label');
      const input = row.querySelector('input');
      const remove = row.querySelector('button');
      input.id = 'extraGuest' + (i + 1);
      label.htmlFor = input.id;
      label.textContent = 'Convidado adicional ' + (i + 1) + ' *';
      remove.setAttribute('aria-label', 'Remover convidado adicional ' + (i + 1));
      remove.hidden = finished;
    });
    countLabel.textContent = n + (n === 1 ? ' pessoa' : ' pessoas') + ' nesta confirmação.';
    addButton.disabled = locked || rows.length >= maxAdditional;
    addButton.hidden = finished;
    submit.hidden = finished;
    submit.textContent = state === 'sending' ? 'Confirmando...' : 'Confirmar presença';
    form.setAttribute('aria-busy', String(state === 'sending'));
  }

  function addGuest() {
    if (!canEdit() || extraList.children.length >= maxAdditional) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'rsvp-guest';
    const field = document.createElement('div');
    field.className = 'field';
    const label = document.createElement('label');
    label.className = 'field-label';
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Nome e sobrenome';
    input.required = true;
    input.minLength = 2;
    input.maxLength = 120;
    input.dataset.guest = 'true';
    field.append(label, input);
    const remove = document.createElement('button');
    remove.className = 'button button-subtle';
    remove.type = 'button';
    remove.textContent = 'Remover';
    remove.addEventListener('click', () => {
      if (!canEdit()) return;
      wrapper.remove();
      updateControls();
      setFeedback('');
      addButton.focus();
    });
    wrapper.append(field, remove);
    extraList.appendChild(wrapper);
    setFeedback('');
    updateControls();
    input.focus();
  }

  addButton.addEventListener('click', addGuest);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!canEdit()) return;
    const clean = el => el.value.normalize('NFC').trim().replace(/\s+/g, ' ');
    const name = clean(byId('primaryGuest'));
    const extras = [...extraList.querySelectorAll('input[data-guest]')].map(clean);
    const names = [name, ...extras];
    if (names.some(n => n.length < 2 || n.length > 120)) {
      setFeedback('Preencha o nome completo de todas as pessoas antes de confirmar.', true);
      return;
    }
    if (new Set(names.map(n => n.toLocaleLowerCase('pt-BR'))).size !== names.length) {
      setFeedback('Há nomes repetidos nesta confirmação. Verifique os convidados.', true);
      return;
    }
    if (byId('websiteAddress').value.trim()) return;

    state = 'sending';
    updateControls();
    setFeedback('');
    try {
      const { error } = await db.from('rsvp_confirmations').insert({
        primary_guest: name,
        additional_guests: extras
      });
      if (error) throw error;
      state = 'finished';
      title.textContent = 'Presença confirmada';
      explainer.hidden = true;
      const n = names.length;
      setFeedback('Confirmamos a presença de ' + n + (n === 1 ? ' pessoa' : ' pessoas') +
        ' para 13 de março de 2027. Para alterar os nomes, fale com os noivos.');
    } catch (error) {
      state = 'editing';
      if (app.rsvpClosed() || /prazo de confirma[cç][aã]o encerrado/i.test(error.message || '')) {
        closeForm();
      } else if (error.code === '23505') {
        setFeedback('Já recebemos uma confirmação com esses nomes. Não é preciso enviar de novo. Se precisar de ajuda ou houver pessoas com nomes iguais, fale com os noivos.', true);
      } else if (error.code === '23514') {
        setFeedback('Confira se todos os nomes estão completos e sem repetições. Se precisar de ajuda, fale com os noivos.', true);
      } else {
        setFeedback('Não conseguimos confirmar sua presença agora. Verifique a conexão e tente novamente. Se o problema continuar, fale com os noivos.', true);
      }
    } finally {
      updateControls();
    }
  });

  app.watchRsvpDeadline(closeForm);
  if (state === 'closed') return;
  try {
    db = app.createDb();
  } catch (error) {
    console.error('Falha ao iniciar a confirmação', error.name);
  }
  if (db) state = 'editing';
  setup.hidden = !!db;
  form.hidden = !db;
  updateControls();
})();
