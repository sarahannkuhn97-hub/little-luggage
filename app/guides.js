'use strict';

const BAG = 'baby';
const PARENT = 'parent';
const TODO = 'todo';
const EARLY = 'early';
const NIGHT = 'night';
const DAY = 'day';

const TRAVEL = [
  ['Nappies', BAG, NIGHT, 'Use your usual daily count × travel days, plus spares. Keep a few in the day bag.', false],
  ['Wipes and changing mat', BAG, NIGHT, 'Keep a small change kit where you can reach it.'],
  ['Nappy bags or wet bag', BAG, EARLY, 'For used nappies and wet outfits.'],
  ['Bodysuits and sleepsuits', BAG, EARLY, 'Pack clothes that fit now, with a spare outfit in the day bag.'],
  ['Muslins or burp cloths', BAG, EARLY, 'Tuck a spare into the feeding bag.'],
  ['Weather-appropriate layers', BAG, NIGHT, 'Check the forecast before choosing layers.'],
  ['Travel cot or bassinet and fitted sheet', BAG, NIGHT, 'If needed, bring a suitable firm, flat sleep space with its fitted sheet.'],
  ['Feeding supplies you use at home', BAG, DAY, 'Pick the bottles, teats, pump parts or formula that fit your feeding routine.'],
  ['Bottle or pump cleaning kit', BAG, EARLY, 'If needed, pack a brush, washing supplies and somewhere clean to air-dry parts.'],
  ['Cool bag and frozen ice packs', BAG, DAY, 'If travelling with expressed milk, plan storage before leaving.'],
  ['Infant car seat', BAG, DAY, 'If travelling by car, fit the appropriate rear-facing seat before leaving.'],
  ['Pram or baby carrier', BAG, DAY, 'Choose what suits your transport and destination.'],
  ['Baby’s clinic card or health booklet', BAG, EARLY, 'Keep it with your travel documents.'],
  ['Clothes and spare top', PARENT, EARLY, 'Keep a fresh top handy for spills.'],
  ['Toiletries and essentials', PARENT, NIGHT, 'Leave the things you still need in a small grab bag.'],
  ['Phone, charger and power bank', PARENT, DAY],
  ['Water bottle and snacks', PARENT, DAY],
  ['Prescription medicines', PARENT, DAY, 'Bring your usual supply and keep it accessible.'],
  ['IDs, booking details and wallet', PARENT, NIGHT],
  ['Confirm baby’s sleep setup at your destination', TODO, EARLY],
  ['Check feeding and cleaning facilities', TODO, EARLY],
  ['Check airline and carry-on rules if flying', TODO, EARLY],
  ['Load the last-use items and check keys', TODO, DAY],
];

const AGES = {
  '1': { label: '1 month', tip: 'Focus on feeds, nappy changes and easy outfit changes. Keep the change kit within reach.', items: [
    ['Extra newborn-size outfit for the day bag', BAG, NIGHT, 'Check the fit before packing.'],
    ['Confirm how you’ll manage feeds in transit', TODO, EARLY, 'Plan stops or easy access to the supplies you already use.'],
  ] },
  '2': { label: '2 months', tip: 'Recheck clothing and nappy sizes. Keep a change of clothes handy for spills on the move.', items: [
    ['Spare fitted cot sheet', BAG, EARLY, 'Handy for a quick change after a leak.'],
    ['Recheck clothing and nappy sizes', TODO, EARLY],
  ] },
  '3': { label: '3 months', tip: 'Pack a familiar item for awake time and use the same safe sleep setup away from home.', items: [
    ['Small washable toy for awake time', BAG, EARLY, 'Choose a familiar, age-appropriate toy. Keep the sleep space clear.'],
    ['Recheck car-seat harness fit', TODO, NIGHT, 'Follow your seat manual.'],
  ] },
  other: { label: 'Other age', tip: 'Start with your routine at home, then adjust for the trip length, weather and access to laundry.', items: [] },
};

const HOSPITAL = [
  ['Newborn nappies and wipes', BAG, EARLY, 'Ask the maternity unit what they provide.', false],
  ['Baby vests and sleepsuits', BAG, EARLY, 'Pack a few easy changes and a going-home outfit.'],
  ['Baby socks and hat', BAG, EARLY, 'Pack for the trip home and follow your maternity team’s guidance.'],
  ['Muslins and travel blanket', BAG, EARLY, 'Keep loose blankets out of baby’s sleep space.'],
  ['Feeding supplies agreed with maternity team', BAG, EARLY, 'Check what to bring for your feeding plan.'],
  ['Infant car seat for going home', BAG, NIGHT, 'If travelling by car, fit the seat ahead of time.'],
  ['Maternity notes, ID and hospital paperwork', PARENT, NIGHT],
  ['Maternity pads and spare underwear', PARENT, EARLY, '', false],
  ['Loose sleepwear and going-home clothes', PARENT, EARLY],
  ['Slippers, toiletries and towel', PARENT, EARLY],
  ['Nursing bra and breast pads, if using', PARENT, EARLY],
  ['Long charging cable and phone', PARENT, DAY],
  ['Water bottle and snacks for you or your support person', PARENT, NIGHT],
  ['Regular prescribed medication', PARENT, DAY, 'Check your plan with the maternity unit.'],
  ['Support person’s spare top and toiletries', PARENT, EARLY],
  ['Confirm admission details and what the hospital supplies', TODO, EARLY],
  ['Arrange transport, parking and care for siblings or pets', TODO, EARLY],
  ['Show your support person where the bags and documents are', TODO, NIGHT],
];

const SOURCES = [
  ['NHS', 'Hospital bag checklist', 'https://www.nhs.uk/best-start-in-life/pregnancy/preparing-for-labour-and-birth/hospital-bag-checklist/'],
  ['Mediclinic South Africa', 'Packing for hospital', 'https://www.mediclinic.co.za/en/corporate/mediclinicbaby/guide-to-pregnancy-baby-care/preparing-for-childbirth/packing-for-hospital.html'],
  ['American Academy of Pediatrics', 'Flying with baby', 'https://www.healthychildren.org/English/safety-prevention/on-the-go/Pages/Flying-with-Baby.aspx'],
  ['American Academy of Pediatrics', 'Safer sleep for babies', 'https://www.healthychildren.org/English/ages-stages/baby/sleep/Pages/a-parents-guide-to-safe-sleep.aspx'],
  ['CDC Yellow Book', 'Travelling safely with infants and children', 'https://www.cdc.gov/yellow-book/hcp/family-travel/traveling-safely-with-infants-and-children.html'],
  ['CDC Yellow Book', 'Travel and breastfeeding', 'https://www.cdc.gov/yellow-book/hcp/family-travel/travel-and-breastfeeding.html'],
];
