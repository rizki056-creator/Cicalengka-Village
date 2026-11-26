import type { InteriorTemplateDef, InteriorTemplateId } from '../../../types/game';

import stasiunHallJson from './stasiun_hall.json';
import klinikJson from './klinik.json';
import bankJson from './bank.json';
import kantorPemerintahJson from './kantor_pemerintah.json';
import kantorPolisiDenganSelJson from './kantor_polisi_dengan_sel.json';
import kelasJson from './kelas.json';
import penampunganJson from './penampungan.json';
import mckJson from './mck.json';
import tokoKecilJson from './toko_kecil.json';
import minimarketJson from './minimarket.json';
import pasarLorongJson from './pasar_lorong.json';
import showroomJson from './showroom.json';
import bengkelJson from './bengkel.json';
import hunianKosJson from './hunian_kos.json';
import hunianKontrakanJson from './hunian_kontrakan.json';
import hunianRumahJson from './hunian_rumah.json';
import pabrikJson from './pabrik.json';
import masjidJson from './masjid.json';

export const INTERIOR_TEMPLATES: Record<InteriorTemplateId, InteriorTemplateDef> = {
  stasiun_hall: stasiunHallJson as InteriorTemplateDef,
  klinik: klinikJson as InteriorTemplateDef,
  bank: bankJson as InteriorTemplateDef,
  kantor_pemerintah: kantorPemerintahJson as InteriorTemplateDef,
  kantor_polisi_dengan_sel: kantorPolisiDenganSelJson as InteriorTemplateDef,
  kelas: kelasJson as InteriorTemplateDef,
  penampungan: penampunganJson as InteriorTemplateDef,
  mck: mckJson as InteriorTemplateDef,
  toko_kecil: tokoKecilJson as InteriorTemplateDef,
  minimarket: minimarketJson as InteriorTemplateDef,
  pasar_lorong: pasarLorongJson as InteriorTemplateDef,
  showroom: showroomJson as InteriorTemplateDef,
  bengkel: bengkelJson as InteriorTemplateDef,
  hunian_kos: hunianKosJson as InteriorTemplateDef,
  hunian_kontrakan: hunianKontrakanJson as InteriorTemplateDef,
  hunian_rumah: hunianRumahJson as InteriorTemplateDef,
  pabrik: pabrikJson as InteriorTemplateDef,
  masjid: masjidJson as InteriorTemplateDef,
};

export const ALL_INTERIOR_TEMPLATE_IDS = Object.keys(INTERIOR_TEMPLATES) as InteriorTemplateId[];

export function getInteriorTemplate(templateId: InteriorTemplateId): InteriorTemplateDef {
  return INTERIOR_TEMPLATES[templateId];
}
