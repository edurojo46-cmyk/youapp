#!/usr/bin/env node
/**
 * YOUAPP TV — 🎙️ CURADOR DE CANALES EXPERTOS MUSICALES (RSS OFICIAL · US$ 0)
 * Ingesta sesiones en vivo, bandas nuevas y lanzamientos de 11 curadores humanos de
 * referencia mundial (KEXP, NPR Tiny Desk, COLORS, Audiotree, La Blogothèque,
 * Sofar Sounds, Habibi Funk, Fania Records, Cercle, Boiler Room, Stones Throw).
 * 100 % verificado embebible vía YouTube oEmbed · 0 cuota API.
 */
import fs from 'node:fs';
import path from 'node:path';

export const EXPERT_CHANNELS = [
  { id: 'UC3I2GFN_F8WudD_2jUZbojA', name: 'KEXP', tag: 'exp-kexp', pillar: 'oro-clasicos' },
  { id: 'UC4eYXhJI4-7wSWc8UNRwD4A', name: 'NPR Music · Tiny Desk', tag: 'exp-tiny-desk', pillar: 'oro-soul' },
  { id: 'UC2Qw1dzXDBAZPwS7zm37g8g', name: 'COLORS', tag: 'exp-colors', pillar: 'oro-soul' },
  { id: 'UCWjmAUHmajb1-eo5WKk_22A', name: 'Audiotree', tag: 'exp-audiotree', pillar: 'oro-clasicos' },
  { id: 'UCFAKGci5lneha2x4XMbzYrQ', name: 'La Blogothèque', tag: 'exp-blogotheque', pillar: 'oro-mundo' },
  { id: 'UCRLZb8PpI9N7COmYqHiDH7A', name: 'Sofar Sounds', tag: 'exp-sofar', pillar: 'oro-mundo' },
  { id: 'UCSzlOYn5Ae0KO94AWy7XeVw', name: 'Habibi Funk', tag: 'exp-habibi-funk', pillar: 'oro-mundo' },
  { id: 'UC8ZpFsxodudZcJRBLq6aQTA', name: 'Fania Records', tag: 'exp-fania', pillar: 'oro-mundo' },
  { id: 'UCPKT_csvP72boVX0XrMtagQ', name: 'Cercle', tag: 'exp-cercle', pillar: 'oro-maestros' },
  { id: 'UCGBpxWJr9FNOcFYA5GkKrMg', name: 'Boiler Room', tag: 'exp-boiler-room', pillar: 'oro-mundo' },
  { id: 'UC0L0PDO9kUS46JC1wEjLEbg', name: 'Stones Throw', tag: 'exp-stones-throw', pillar: 'oro-soul' },
  // Hubs editoriales oficiales de Vevo (sesiones en vivo HD, estrenos y Vevo Ctrl · 0 cuota API)
  { id: 'UC2pmfLm7iq6Ov1UwYrWYkZA', name: 'Vevo', tag: 'exp-vevo', pillar: 'oro-mundo' },
  { id: 'UC-7BJPPk_oQGTED1XQA_DTw', name: 'Vevo DSCVR', tag: 'exp-vevo-dscvr', pillar: 'oro-mundo' },
  { id: 'UCmC_eIBo4e4KDGJzdi57r9g', name: 'Vevo Ctrl', tag: 'exp-vevo-ctrl', pillar: 'oro-mundo' },
  { id: 'UCY14-R0pMrQzLne7lbTqRvA', name: 'Vevo UK', tag: 'exp-vevo-uk', pillar: 'oro-mundo' },
  { id: 'UCfsx8uwsabY9FdbPZOlNrcA', name: 'Vevo España / Latino', tag: 'exp-vevo-es', pillar: 'oro-mundo' },
  { id: 'UC0t9HSnAFStdSrlHs5K7raA', name: 'Vevo France', tag: 'exp-vevo-fr', pillar: 'oro-mundo' },
  { id: 'UCPZ-rkkRqY6OnjNBFs0LAJA', name: 'Vevo Brasil', tag: 'exp-vevo-br', pillar: 'oro-mundo' },
  { id: 'UC4DvDRnXacKVQq7I7AB9BJg', name: 'Vevo Italia', tag: 'exp-vevo-it', pillar: 'oro-mundo' },
  // Ola 1 — Sesiones en vivo élite & festivales (verificados RSS + oEmbed horizontal)
  { id: 'UCKoafhJ9dkAWaEvlXCiBBwA', name: 'BBC Radio 1 Live Lounge', tag: 'exp-live-lounge', pillar: 'oro-clasicos' },
  { id: 'UCZtDUmC3W7j25XHZWFT_XgQ', name: 'BBC Music', tag: 'exp-bbc-music', pillar: 'oro-clasicos' },
  { id: 'UCYgrU7yPx4bSRZiLP_A-lsw', name: 'From The Basement', tag: 'exp-basement', pillar: 'oro-clasicos' },
  { id: 'UC_PscE_7n8SiMspieMGMK_A', name: 'Paste Studio', tag: 'exp-paste', pillar: 'oro-clasicos' },
  { id: 'UCwfYU2M8TBAus0TIaNtjxlQ', name: 'Jam in the Van', tag: 'exp-jam-van', pillar: 'oro-clasicos' },
  { id: 'UCd2KNtfphz8HvYzM4pwtHmg', name: 'triple j Like A Version', tag: 'exp-triplej', pillar: 'oro-clasicos' },
  { id: 'UCbggvSgqq4OwDzFtCfH6gqg', name: 'Sessions Live', tag: 'exp-sessions', pillar: 'oro-mundo' },
  { id: 'UC-smeLB9AnOTeypr1YyjJ3A', name: 'ARTE Concert', tag: 'exp-arte-concert', pillar: 'oro-maestros' },
  { id: 'UC7kI8WjpCfFoMSNDuRh_4lA', name: 'Pitchfork', tag: 'exp-pitchfork', pillar: 'oro-clasicos' },
  { id: 'UCXIyz409s7bNWVcM-vjfdVA', name: 'Majestic Casual', tag: 'exp-majestic', pillar: 'oro-soul' },
  { id: 'UCQmEioliO9mSfg3VpcMjPoQ', name: 'Soulection', tag: 'exp-soulection', pillar: 'oro-soul' },
  // Ola 1 — Sellos históricos (Jazz, Clásica Pura, Electrónica, Indie, MPB/Bossa, Rock AR, World)
  { id: 'UCLd5ucnvGl5A0lohJQWVIsw', name: 'Blue Note Records', tag: 'exp-blue-note', pillar: 'oro-maestros' },
  { id: 'UCTfo_zdInq_QZJIt2Go2H5Q', name: 'Verve Records', tag: 'exp-verve', pillar: 'oro-maestros' },
  { id: 'UCa1tsAqPfGsmOydOiDeIywQ', name: 'ECM Records', tag: 'exp-ecm', pillar: 'oro-maestros' },
  { id: 'UC34DbNyD_0t8tnOc5V38Big', name: 'Deutsche Grammophon', tag: 'exp-dg', pillar: 'oro-maestros' },
  { id: 'UCwWWbo90m_RsbjmrBCccvJQ', name: 'Decca Classics', tag: 'exp-decca', pillar: 'oro-maestros' },
  { id: 'UC1pfwysp1EC5P4qE-Eo97HA', name: 'Warner Classics', tag: 'exp-warner-classics', pillar: 'oro-maestros' },
  { id: 'UCEXRv_qihRwjsV91ftx23-A', name: 'Ninja Tune', tag: 'exp-ninja-tune', pillar: 'oro-maestros' },
  { id: 'UCvbd4lVoe8ur0zJJRuuhC_Q', name: 'Warp Records', tag: 'exp-warp', pillar: 'oro-maestros' },
  { id: 'UCbDgBFAketcO26wz-pR6OKA', name: 'Anjunadeep', tag: 'exp-anjunadeep', pillar: 'oro-maestros' },
  { id: 'UCsgEkEWaXKQwrhlLHFbcQFw', name: 'Sub Pop', tag: 'exp-sub-pop', pillar: 'oro-clasicos' },
  { id: 'UCWEtnEiVwUy7mwFeshyAWLA', name: 'Rhino Records', tag: 'exp-rhino', pillar: 'oro-clasicos' },
  { id: 'UCjfUswb3Ffe4ASkpRO-SoCQ', name: 'Sony Music Argentina', tag: 'exp-sony-ar', pillar: 'oro-clasicos' },
  { id: 'UCDedmKlcV4qoJZOW7H8KhQw', name: 'PopArt Discos', tag: 'exp-popart', pillar: 'oro-clasicos' },
  { id: 'UCK_7uFzY1qxGpT3BiYHAoxg', name: 'Nacional Records', tag: 'exp-nacional-rec', pillar: 'oro-mundo' },
  { id: 'UC0MFq331Z7_CoSFimP84Mbw', name: 'Biscoito Fino (MPB/Bossa)', tag: 'exp-biscoito-fino', pillar: 'oro-mundo' },
  { id: 'UCGuPSXfz9D5w-omTZACdJ7g', name: 'Deckdisc Brasil', tag: 'exp-deckdisc', pillar: 'oro-mundo' },
  { id: 'UCXC3VvleQnzW0FCYE5wRPyQ', name: 'World Circuit Records', tag: 'exp-world-circuit', pillar: 'oro-mundo' },
  { id: 'UChwsdJhw39wrCg1upk2fSZg', name: 'Analog Africa', tag: 'exp-analog-africa', pillar: 'oro-mundo' },
  { id: 'UCUpwbPnDuNKhsDzkqRHCLhA', name: 'Real World Records', tag: 'exp-real-world', pillar: 'oro-mundo' },
  // Ola 2 — Huecos Rokola: Clásica Pura, Electrónica Elegante, Bossa/MPB, Folklore, Rock Nacional, Bolero, Salsa, Cuarteto, Nu-Jazz
  { id: 'UCxt3ESHv8W9Lavl3zfBkkzQ', name: 'Sony Classical', tag: 'exp-sony-classical', genre: 'clasica-intima', pillar: 'oro-maestros' },
  { id: 'UCtRkmSO4PrhJ4TzNOmFIwjw', name: 'Berliner Philharmoniker', tag: 'exp-berlin-phil', genre: 'clasica-intima', pillar: 'oro-maestros' },
  { id: 'UCY1yTIi-DaxPbNtLCnwAM1g', name: 'London Symphony Orchestra', tag: 'exp-lso', genre: 'clasica-intima', pillar: 'oro-maestros' },
  { id: 'UCiyuYC0D4-AO0AonCfMifPQ', name: 'hr-Sinfonieorchester Frankfurt', tag: 'exp-hr-sinfonie', genre: 'clasica-intima', pillar: 'oro-maestros' },
  { id: 'UCqHyRvOUHhUh2yBUeiZMKHQ', name: 'Erased Tapes (Neoclassical)', tag: 'exp-erased-tapes', genre: 'clasica-intima', pillar: 'oro-maestros' },
  { id: 'UCQxsahIsaO7_nDwVlFRMQiA', name: 'Ludovico Einaudi', tag: 'exp-einaudi', genre: 'clasica-intima', pillar: 'oro-maestros' },
  { id: 'UC-n5eIZ0AecwjWyXYeSwXkA', name: 'Max Richter', tag: 'exp-max-richter', genre: 'clasica-intima', pillar: 'oro-maestros' },
  { id: 'UC9XfDqYSm6ezuw0y_u3t_4A', name: 'Ólafur Arnalds', tag: 'exp-olafur-arnalds', genre: 'clasica-intima', pillar: 'oro-maestros' },
  { id: 'UCJUSZH98MEv0Sa5KKeP-PPQ', name: 'Defected Records', tag: 'exp-defected', genre: 'electronica', pillar: 'oro-maestros' },
  { id: 'UCH3RGiX9bimOPwQmEgrMAtg', name: 'Afterlife', tag: 'exp-afterlife', genre: 'electronica', pillar: 'oro-maestros' },
  { id: 'UCYzx8QoAiRb69fEgyBInAug', name: 'Keinemusik', tag: 'exp-keinemusik', genre: 'electronica', pillar: 'oro-maestros' },
  { id: 'UC6iin46o7SrAsnl9ig__vlw', name: 'RÜFÜS DU SOL', tag: 'exp-rufus', genre: 'electronica', pillar: 'oro-maestros' },
  { id: 'UCXF6DMVLIVRr2OQAqyfEGeg', name: 'Fred again..', tag: 'exp-fred-again', genre: 'electronica', pillar: 'oro-maestros' },
  { id: 'UCQdCIrTpkhEH5Z8KPsn7NvQ', name: 'Mixmag Lab', tag: 'exp-mixmag', genre: 'electronica', pillar: 'oro-maestros' },
  { id: 'UCi3WG3NGWPDrfKjBDvM0niQ', name: 'HÖR Berlin', tag: 'exp-hor-berlin', genre: 'electronica', pillar: 'oro-maestros' },
  { id: 'UCBywdtzY7_SvIhy8DFPRQzw', name: 'Hernán Cattáneo', tag: 'exp-cattaneo', genre: 'electronica', pillar: 'oro-maestros' },
  { id: 'UC4EZ1VRVao2-bByh-x8O6PQ', name: 'Marisa Monte', tag: 'exp-marisa-monte', genre: 'bossa-nova', pillar: 'oro-mundo' },
  { id: 'UCEu4zYAMGPBi3vGAiEA5srg', name: 'Seu Jorge', tag: 'exp-seu-jorge', genre: 'bossa-nova', pillar: 'oro-mundo' },
  { id: 'UCQkUNXUhkm6KewHbDxK_g0g', name: 'Djavan', tag: 'exp-djavan', genre: 'bossa-nova', pillar: 'oro-mundo' },
  { id: 'UCEATCATai_oafDuqKssZITw', name: 'Som Livre Brasil', tag: 'exp-som-livre', genre: 'bossa-nova', pillar: 'oro-mundo' },
  { id: 'UCetq_ZOSLiWxiwNXMniNR9g', name: 'Mercedes Sosa', tag: 'exp-mercedes-sosa', genre: 'folklore', pillar: 'oro-clasicos' },
  { id: 'UCp0x0iqZJhBIRYhuhwWX91A', name: 'Abel Pintos', tag: 'exp-abel-pintos', genre: 'folklore', pillar: 'oro-clasicos' },
  { id: 'UCPtWSu00zGwITNcRIQvjzmQ', name: 'Los Nocheros', tag: 'exp-los-nocheros', genre: 'folklore', pillar: 'oro-clasicos' },
  { id: 'UC56dYLjxQUThYGqceDJUUKQ', name: 'Jorge Rojas', tag: 'exp-jorge-rojas', genre: 'folklore', pillar: 'oro-clasicos' },
  { id: 'UCMIb8--yPdP32qOiyZXG-eg', name: 'Divididos', tag: 'exp-divididos', genre: 'rock-nacional', pillar: 'oro-clasicos' },
  { id: 'UCyEkygywMOCJIOhx1DJTYYw', name: 'Andrés Calamaro', tag: 'exp-calamaro', genre: 'rock-nacional', pillar: 'oro-clasicos' },
  { id: 'UC_MAancGcA0YeACrpSwokhQ', name: 'Soda Stereo', tag: 'exp-soda-stereo', genre: 'rock-nacional', pillar: 'oro-clasicos' },
  { id: 'UC6r3CG3J2zEtJt0XabdOwug', name: 'Él Mató a un Policía Motorizado', tag: 'exp-el-mato', genre: 'rock-nacional', pillar: 'oro-clasicos' },
  { id: 'UCzY1-NKVNDA4UpE4MmTq0eg', name: 'WOS', tag: 'exp-wos', genre: 'rock-nacional', pillar: 'oro-clasicos' },
  { id: 'UCKw8oP0rF37jTEq_3R8O5Mg', name: 'Natalia Lafourcade', tag: 'exp-lafourcade', genre: 'bolero', pillar: 'oro-mundo' },
  { id: 'UCiKsRIULyLr783nNZm-JlAQ', name: 'Marc Anthony', tag: 'exp-marc-anthony', genre: 'salsa', pillar: 'oro-mundo' },
  { id: 'UC9KvDJG-v_Pvceni6W2d1hg', name: 'Luck Ra', tag: 'exp-luck-ra', genre: 'cuarteto', pillar: 'oro-clasicos' },
  { id: 'UCkpuDtzkZdavEqgXzLr9-Uw', name: 'Gondwana Records (Nu-Jazz)', tag: 'exp-gondwana', genre: 'jazz', pillar: 'oro-maestros' },
  { id: 'UC-dbAMT_ZkZlByJge49qlfA', name: 'Brownswood Recordings', tag: 'exp-brownswood', genre: 'jazz', pillar: 'oro-maestros' },
  { id: 'UCo1t7ajBc5r44Ejxnod-h7Q', name: 'Snarky Puppy', tag: 'exp-snarky-puppy', genre: 'jazz', pillar: 'oro-maestros' },
  { id: 'UCbI0u4X87G0Ddvw6V7VpDLg', name: 'Robert Glasper', tag: 'exp-glasper', genre: 'jazz', pillar: 'oro-maestros' },
  { id: 'UCZGBua-dvwfSdcF9AskDIgw', name: 'Khruangbin', tag: 'exp-khruangbin', genre: 'soul', pillar: 'oro-soul' },
  // Ola 3 — 2000s-2020s Indie/Neo-Soul/Pop de Autor & Joyas del Mundo (Francia, Italia, España, Japón, México, África)
  { id: 'UCdI8MAC5HoPJSJ4zrgDDI-Q', name: 'Tame Impala', tag: 'exp-tame-impala', genre: 'indie', pillar: 'oro-clasicos' },
  { id: 'UC-KTRBl9_6AX10-Y7IKwKdw', name: 'Arctic Monkeys', tag: 'exp-arctic-monkeys', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UCq19-LqvG35A-30oyAiPiqA', name: 'Radiohead', tag: 'exp-radiohead', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UCfIXdjDQH9Fau7y99_Orpjw', name: 'Gorillaz', tag: 'exp-gorillaz', genre: 'indie', pillar: 'oro-clasicos' },
  { id: 'UC_kRDKYrUlrbtrSiyu5Tflg', name: 'Daft Punk', tag: 'exp-daft-punk', genre: 'electronica', pillar: 'oro-maestros' },
  { id: 'UC2as7PrmUgmdZAkMIWNY6EQ', name: 'Parcels', tag: 'exp-parcels', genre: 'soul', pillar: 'oro-soul' },
  { id: 'UCKXs11Oj1codrEy33D6XgkQ', name: 'Tom Misch', tag: 'exp-tom-misch', genre: 'soul', pillar: 'oro-soul' },
  { id: 'UCQr1Q3uFt1K7KhMkDxa9q2w', name: 'Leon Bridges', tag: 'exp-leon-bridges', genre: 'soul', pillar: 'oro-soul' },
  { id: 'UCVMSK1i_uksa4FrXZZqGYvw', name: 'Anderson .Paak', tag: 'exp-anderson-paak', genre: 'soul', pillar: 'oro-soul' },
  { id: 'UCyWhax3C9dATbDI170G4sxQ', name: 'Kamasi Washington', tag: 'exp-kamasi', genre: 'jazz', pillar: 'oro-maestros' },
  { id: 'UCBJtGODWGrM3fdQ0G5E9uAQ', name: 'Norah Jones', tag: 'exp-norah-jones', genre: 'jazz', pillar: 'oro-maestros' },
  { id: 'UCqFBqTGrvgHhMVbQ1YWgzsw', name: 'Amy Winehouse', tag: 'exp-amy-winehouse', genre: 'soul', pillar: 'oro-soul' },
  { id: 'UCsRM0YB_dabtEPGPTKo-gcw', name: 'Adele', tag: 'exp-adele', genre: 'pop', pillar: 'oro-clasicos' },
  { id: 'UCDPM_n1atn2ijUwHd0NNRQw', name: 'Coldplay', tag: 'exp-coldplay', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UC5MujsH-hrVWHBBfSSmv18A', name: 'Florence + The Machine', tag: 'exp-florence', genre: 'indie', pillar: 'oro-clasicos' },
  { id: 'UCeiRyLo_Q9q4tlv9aaQJF5w', name: 'The National', tag: 'exp-the-national', genre: 'indie', pillar: 'oro-clasicos' },
  { id: 'UCci2c90HJbY0VAS3_eLF3Wg', name: 'Bon Iver', tag: 'exp-bon-iver', genre: 'indie', pillar: 'oro-clasicos' },
  { id: 'UCOMsN9AXZP9Jey0Pl8BBf2g', name: 'Vampire Weekend', tag: 'exp-vampire-weekend', genre: 'indie', pillar: 'oro-clasicos' },
  { id: 'UCR4a2QKvUuLvLGA6M5MM2ew', name: 'Jungle', tag: 'exp-jungle', genre: 'soul', pillar: 'oro-soul' },
  { id: 'UCxqkOxQYocXRtSqlotgXh7w', name: 'FKJ', tag: 'exp-fkj', genre: 'soul', pillar: 'oro-soul' },
  { id: 'UCziEr_GZWLu6CQQbCizMgYg', name: "L'Impératrice", tag: 'exp-limperatrice', genre: 'electronica', pillar: 'oro-mundo' },
  { id: 'UCXF0YCBWewAj3RytJUAivGA', name: 'Stromae', tag: 'exp-stromae', genre: 'pop', pillar: 'oro-mundo' },
  { id: 'UCwB2YGluOTsIeoafUhaAYiQ', name: 'AIR (Francia)', tag: 'exp-air', genre: 'electronica', pillar: 'oro-mundo' },
  { id: 'UCwyiPnNlT8UABRmGmU0T9jg', name: 'Phoenix (Francia)', tag: 'exp-phoenix', genre: 'indie', pillar: 'oro-mundo' },
  { id: 'UCmQZ7aYY8YH6HHhY2Jx2a9Q', name: 'Zaz (Francia)', tag: 'exp-zaz', genre: 'pop', pillar: 'oro-mundo' },
  { id: 'UCQt9awGIFZeldFsATZNeJag', name: 'ROSALÍA (España)', tag: 'exp-rosalia', genre: 'pop', pillar: 'oro-mundo' },
  { id: 'UC4aeTjARGAiYqsoca-2JTIg', name: 'Vetusta Morla (España)', tag: 'exp-vetusta-morla', genre: 'rock', pillar: 'oro-mundo' },
  { id: 'UCgQna2EqpzqzfBjlSmzT72w', name: 'Måneskin (Italia)', tag: 'exp-maneskin', genre: 'rock', pillar: 'oro-mundo' },
  { id: 'UCb4JB8-ZAeceuR7EPCPOPzg', name: 'Andrea Bocelli (Italia)', tag: 'exp-bocelli', genre: 'clasica-intima', pillar: 'oro-mundo' },
  { id: 'UC9zY_E8mcAo_Oq772LEZq8Q', name: 'THE FIRST TAKE (Japón)', tag: 'exp-first-take', genre: 'pop', pillar: 'oro-mundo' },
  { id: 'UC_5bueJxjzBN94UoXIjnE-A', name: 'Café Tacvba (México)', tag: 'exp-cafe-tacvba', genre: 'rock', pillar: 'oro-mundo' },
  { id: 'UCEzDdNqNkT-7rSfSGSr1hWg', name: 'Burna Boy (África)', tag: 'exp-burna-boy', genre: 'soul', pillar: 'oro-mundo' },
  { id: 'UCiSx_RyMYooNKnxTl80983w', name: 'Fela Kuti (Afrobeat)', tag: 'exp-fela-kuti', genre: 'jazz', pillar: 'oro-mundo' },
  { id: 'UCZ3wH-v5zOcq4ZZWI58TGKA', name: 'Tinariwen (África)', tag: 'exp-tinariwen', genre: 'blues', pillar: 'oro-mundo' },
  { id: 'UCiTw2f7FJHEcX9YxqbHg74A', name: 'Putumayo World Music', tag: 'exp-putumayo', genre: 'world', pillar: 'oro-mundo' },
  // Ola 3B — Leyendas icónicas oficiales (cierre rumbo a 15.000)
  { id: 'UCiMhD4jzUqG-IgPzUmmytRQ', name: 'Queen', tag: 'exp-queen', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UCY2qt3dw2TQJxvBrDiYGHdQ', name: 'Pink Floyd', tag: 'exp-pink-floyd', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UCc4K7bAqpdBP8jh1j9XZAww', name: 'The Beatles', tag: 'exp-beatles', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UC8YgWcDKi1rLbQ1OtrOHeDw', name: 'David Bowie', tag: 'exp-bowie', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UCv3mNSNjuWldihk1DUdnGtw', name: 'Prince', tag: 'exp-prince', genre: 'soul', pillar: 'oro-soul' },
  { id: 'UCAlTDckOOQ2jREOvuCShGbw', name: 'Bob Marley', tag: 'exp-bob-marley', genre: 'reggae', pillar: 'oro-mundo' },
  { id: 'UC1ZS17c0DlqUjsXZK3K_bgA', name: 'Miles Davis', tag: 'exp-miles-davis', genre: 'jazz', pillar: 'oro-maestros' },
  { id: 'UCJtvg6ZFwzdFdtcHBqetvwg', name: 'Frank Sinatra', tag: 'exp-sinatra', genre: 'jazz', pillar: 'oro-maestros' },
  { id: 'UCGD7CfG3JgZF52QpIRivV1Q', name: 'Stevie Wonder', tag: 'exp-stevie-wonder', genre: 'soul', pillar: 'oro-soul' },
  { id: 'UCQAUhyiS7OeiVuRVzu_Pk-w', name: 'Marvin Gaye', tag: 'exp-marvin-gaye', genre: 'soul', pillar: 'oro-soul' },
  { id: 'UCSXcJY1sRgaG-AcR7QssqPA', name: 'Aretha Franklin', tag: 'exp-aretha', genre: 'soul', pillar: 'oro-soul' },
  { id: 'UCAb60rVrvVQVfSgrX1UWb0g', name: 'Fleetwood Mac', tag: 'exp-fleetwood-mac', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UCcd0tBtip8YzdTCUw3OVv_Q', name: 'Elton John', tag: 'exp-elton-john', genre: 'pop', pillar: 'oro-clasicos' },
  { id: 'UCd-0G9JIL0hhxzMEkL51lLw', name: 'Dire Straits', tag: 'exp-dire-straits', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UCI7pNDDat9jR8TjgF48aBDA', name: 'Santana', tag: 'exp-santana', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UCnRI0ay61tY-fKYzzB3fCnw', name: 'Bob Dylan', tag: 'exp-bob-dylan', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UCFMZHIQMgBXTSxsr86Caazw', name: 'Nirvana', tag: 'exp-nirvana', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UClQT6Vnsm6BUm0I5kR26EkQ', name: 'Pearl Jam', tag: 'exp-pearl-jam', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UCEuOwB9vSL1oPKGNdONB4ig', name: 'Red Hot Chili Peppers', tag: 'exp-rhcp', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UCzqZEl0BlvXfkuSOktUl6SQ', name: 'Sting', tag: 'exp-sting', genre: 'pop', pillar: 'oro-clasicos' },
  { id: 'UCEu-COnIL8U8O1aJaKV09Aw', name: 'Luis Miguel', tag: 'exp-luis-miguel', genre: 'bolero', pillar: 'oro-mundo' },
  { id: 'UC5j34OS3TkHQyk4aPFiV5Sg', name: 'Juan Luis Guerra', tag: 'exp-jlg', genre: 'salsa', pillar: 'oro-mundo' },
  { id: 'UCH1HBkTeQNkPlf1OTx1wr2Q', name: 'Charly García', tag: 'exp-charly', genre: 'rock-nacional', pillar: 'oro-clasicos' },
  { id: 'UCOFm_j0F5igEmydrjg1mMHw', name: 'Los Auténticos Decadentes', tag: 'exp-decadentes', genre: 'rock-nacional', pillar: 'oro-clasicos' },
  { id: 'UCd8wWXk6fSa8b8WaZbpWgvg', name: 'Jamiroquai', tag: 'exp-jamiroquai', genre: 'soul', pillar: 'oro-soul' },
  { id: 'UCLqMjQtlnOkknN-FvrtQ0WQ', name: 'Massive Attack', tag: 'exp-massive-attack', genre: 'electronica', pillar: 'oro-maestros' },
  { id: 'UCRkhBVRqjphxAoRj7-rRMcw', name: 'Portishead', tag: 'exp-portishead', genre: 'electronica', pillar: 'oro-maestros' },
  { id: 'UCLdfTpBoh9G_DI3OURnIFOQ', name: 'Blur', tag: 'exp-blur', genre: 'rock', pillar: 'oro-clasicos' },
  { id: 'UCM-CWGUijAC-8idv6k6Fygw', name: 'Depeche Mode', tag: 'exp-depeche-mode', genre: 'electronica', pillar: 'oro-clasicos' },
  { id: 'UCL_zMdXdM51oSi5XpxTvRtQ', name: 'The Cure', tag: 'exp-the-cure', genre: 'rock', pillar: 'oro-clasicos' }
];

const BAD_TITLE_RE =
  /\b(#shorts?|trailer|teaser|announcement|behind the scenes|merch|giveaway|podcast|q&a|interview only|subscribe)\b/i;

function loadEnv(fp) {
  if (!fs.existsSync(fp)) return;
  for (const line of fs.readFileSync(fp, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const eq = t.indexOf('=');
    if (eq > 0 && !process.env[t.slice(0, eq).trim()]) {
      process.env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    }
  }
}

function decodeXml(s) {
  return String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseRss(xml, ch) {
  const out = [];
  const entries = xml.split('<entry>').slice(1);
  for (const raw of entries) {
    const block = raw.split('</entry>')[0] || '';
    const videoId = block.match(/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/)?.[1];
    const title = decodeXml(block.match(/<title>([^<]+)<\/title>/)?.[1] || '').trim();
    const href = block.match(/<link[^>]+href="([^"]+)"/)?.[1] || '';
    const published = block.match(/<published>([^<]+)<\/published>/)?.[1] || new Date().toISOString();
    const views = Number(block.match(/<media:statistics[^>]+views="(\d+)"/)?.[1] || 0);
    if (!videoId || !title) continue;
    if (href.includes('/shorts/') || BAD_TITLE_RE.test(title)) continue;
    out.push({
      video_id: videoId,
      title,
      published,
      views: Number.isFinite(views) && views > 0 ? views : 150000,
      ch
    });
  }
  return out;
}

async function fetchChannelRss(ch) {
  try {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.id}`, {
      signal: AbortSignal.timeout(7000)
    });
    if (!r.ok) return [];
    return parseRss(await r.text(), ch);
  } catch {
    return [];
  }
}

async function verifyOembed(entry) {
  try {
    const r = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${entry.video_id}`)}&format=json`,
      { signal: AbortSignal.timeout(5500) }
    );
    if (!r.ok) return null;
    const d = await r.json();
    // Excluir formato vertical (Shorts encubiertos)
    if (d.height && d.width && Number(d.height) > Number(d.width)) return null;
    return {
      ...entry,
      title: (typeof d.title === 'string' && d.title.trim()) || entry.title,
      creator_name: (typeof d.author_name === 'string' && d.author_name.trim()) || entry.ch.name
    };
  } catch {
    return null;
  }
}

async function main() {
  loadEnv(path.resolve(process.cwd(), '.env'));
  loadEnv(path.resolve(process.cwd(), '.env.local'));
  const sbUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const sbKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!sbUrl || !sbKey) {
    console.error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  console.log(`🎙️  Consultando RSS oficial de ${EXPERT_CHANNELS.length} canales expertos musicales (US$ 0)...`);
  const rssLists = await Promise.all(EXPERT_CHANNELS.map((ch) => fetchChannelRss(ch)));
  const rawEntries = rssLists.flat();
  const deduped = new Map();
  for (const e of rawEntries) {
    if (!deduped.has(e.video_id)) deduped.set(e.video_id, e);
  }
  const candidates = Array.from(deduped.values());
  console.log(`🔎 Encontrados ${candidates.length} candidatos de sesiones/bandas. Verificando oEmbed...`);

  const verified = [];
  for (let i = 0; i < candidates.length; i += 14) {
    const res = await Promise.all(candidates.slice(i, i + 14).map(verifyOembed));
    for (const v of res) if (v) verified.push(v);
  }
  console.log(`✅ Verificados 100 % embebibles (horizontal): ${verified.length} / ${candidates.length}`);

  const exMap = new Map();
  const ids = verified.map((v) => v.video_id);
  for (let i = 0; i < ids.length; i += 50) {
    const rEx = await fetch(
      `${sbUrl}/rest/v1/youapp_index?select=id,provider_content_id,tags,embeddable&provider=eq.youtube&provider_content_id=in.(${ids.slice(i, i + 50).join(',')})`,
      { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` } }
    );
    for (const row of rEx.ok ? await rEx.json() : []) {
      exMap.set(String(row.provider_content_id), row);
    }
  }

  let promoted = 0;
  let inserted = 0;
  const byCh = {};

  for (const v of verified) {
    byCh[v.ch.name] = (byCh[v.ch.name] || 0) + 1;
    const ex = exMap.get(v.video_id);
    const baseTags = [
      'musica',
      'musica-curada',
      'joya-oculta',
      'sesiones-expertos',
      'expertos-musica',
      v.ch.tag,
      v.ch.pillar,
      ...(v.ch.genre ? [v.ch.genre] : []),
      'decade-2020s'
    ];
    if (ex && ex.embeddable !== false) {
      const nextTags = Array.from(new Set([...(ex.tags || []), ...baseTags]));
      const p = await fetch(`${sbUrl}/rest/v1/youapp_index?id=eq.${ex.id}`, {
        method: 'PATCH',
        headers: {
          apikey: sbKey,
          Authorization: `Bearer ${sbKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal'
        },
        body: JSON.stringify({ tags: nextTags })
      });
      if (p.ok) promoted++;
    }
  }

  const fresh = verified.filter((v) => !exMap.has(v.video_id));
  for (let i = 0; i < fresh.length; i += 40) {
    const chunk = fresh.slice(i, i + 40);
    const payload = chunk.map((v) => ({
      video_id: v.video_id,
      url: `https://www.youtube.com/watch?v=${v.video_id}`,
      title: v.title,
      thumbnail: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`,
      provider: 'youtube',
      duration_text: '',
      tags: [
        'musica',
        'musica-curada',
        'joya-oculta',
        'sesiones-expertos',
        'expertos-musica',
        v.ch.tag,
        v.ch.pillar,
        'decade-2020s'
      ],
      provider_content_id: v.video_id,
      creator_name: v.creator_name,
      canonical_url: `https://www.youtube.com/watch?v=${v.video_id}`,
      embed_url: `https://www.youtube.com/embed/${v.video_id}`,
      thumbnail_url: `https://i.ytimg.com/vi/${v.video_id}/hqdefault.jpg`,
      duration_seconds: 300,
      views: v.views,
      language: 'en',
      content_state: 'active',
      embeddable: true,
      source_verified: true,
      source: 'music_experts_rss_v1',
      content_format: 'midform',
      created_at: v.published || new Date().toISOString()
    }));
    const ins = await fetch(`${sbUrl}/rest/v1/youapp_index`, {
      method: 'POST',
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal'
      },
      body: JSON.stringify(payload)
    });
    if (ins.ok) inserted += payload.length;
  }

  console.log(`\n🎙️  CURADOR DE EXPERTOS MUSICALES COMPLETADO (promovidas=${promoted}, nuevas=+${inserted}):`);
  for (const [k, cnt] of Object.entries(byCh).sort()) {
    console.log(`   • ${k}: ${cnt} sesiones verificadas`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
