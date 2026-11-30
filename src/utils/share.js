/**
 * "Send the invitation with…" links for the apps people actually use. Each opens the app with the message
 * already typed; nothing is sent until the person taps send there. (Messenger has no prefill link, so the phone's
 * native share sheet covers it.)
 */
export function shareLinks(url, message = 'Join me on PairPlay 💜') {
  const text = `${message} ${url}`
  const enc = encodeURIComponent
  return [
    { key: 'whatsapp', label: 'WhatsApp', href: `https://wa.me/?text=${enc(text)}` },
    { key: 'viber', label: 'Viber', href: `viber://forward?text=${enc(text)}` },
    { key: 'telegram', label: 'Telegram', href: `https://t.me/share/url?url=${enc(url)}&text=${enc(message)}` },
    { key: 'sms', label: 'Text message', href: `sms:?&body=${enc(text)}` },
    { key: 'email', label: 'Email', href: `mailto:?subject=${enc('Join me on PairPlay')}&body=${enc(text)}` },
  ]
}
