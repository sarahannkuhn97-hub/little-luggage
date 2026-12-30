'use strict';

const BAG = 'baby';
const PARENT = 'parent';
const TODO = 'todo';
const EARLY = 'early';
const NIGHT = 'night';
const DAY = 'day';

const parentGroups = [
  ['Clothes', EARLY, ['Underwear','Socks','Tops','Trousers or shorts','Sleepwear','Comfortable shoes','Jacket or jersey'], ['Swimwear','Sandals','Raincoat','Smart outfit','Workout clothes','Sun hat']],
  ['Toiletries and care', NIGHT, ['Toothbrush','Toothpaste','Deodorant','Hairbrush or comb','Personal medication'], ['Shampoo','Conditioner','Body wash','Moisturiser','Sunscreen','Razor','Period products','Glasses','Contact lenses','Lens solution','Towel']],
  ['Documents and essentials', DAY, ['ID','Wallet','Keys'], ['Passport','Travel tickets','Booking confirmations','Travel insurance details','Driving licence','Cash']],
  ['Electronics', DAY, ['Phone','Phone charger'], ['Power bank','Headphones','Travel adapter','Laptop','Laptop charger']],
  ['Comfort and travel', NIGHT, ['Water bottle'], ['Snacks','Sunglasses','Day bag','Laundry bag','Umbrella','Book','Travel pillow','Earplugs','Sleep mask']]
];
const parentOptions = parentGroups.flatMap(([heading,timing,basics,extras])=>
  [...basics,...extras].map(name=>[name,PARENT,timing,'',name!=='Snacks',heading]));
const basicParentNames = new Set(parentGroups.flatMap(group=>group[2]));
const TRAVEL = [
  ['Nappies', BAG, NIGHT, 'Use your usual daily count × travel days, plus spares. Keep a few in the day bag.', false, 'Nappy changes'],
  ['Wipes and changing mat', BAG, NIGHT, 'Keep a small change kit where you can reach it.', true, 'Nappy changes'],
  ['Nappy bags or wet bag', BAG, EARLY, 'For used nappies and wet outfits.', true, 'Nappy changes'],
  ['Bodysuits and sleepsuits', BAG, EARLY, 'Pack clothes that fit now, with a spare outfit in the day bag.', true, 'Clothes'],
  ['Muslins or burp cloths', BAG, EARLY, 'Tuck a spare into the feeding bag.', true, 'Feeding'],
  ['Weather-appropriate layers', BAG, NIGHT, 'Check the forecast before choosing layers.', true, 'Clothes'],
  ['Travel cot or bassinet and fitted sheet', BAG, NIGHT, 'If needed, bring a suitable firm, flat sleep space with its fitted sheet.', true, 'Sleep'],
  ['Feeding supplies you use at home', BAG, DAY, 'Pick the bottles, teats, pump parts or formula that fit your feeding routine.', true, 'Feeding'],
  ['Bottle or pump cleaning kit', BAG, EARLY, 'If needed, pack a brush, washing supplies and somewhere clean to air-dry parts.', true, 'Feeding'],
  ['Cool bag and frozen ice packs', BAG, DAY, 'If travelling with expressed milk, plan storage before leaving.', true, 'Feeding'],
  ['Infant car seat', BAG, DAY, 'If travelling by car, fit the appropriate rear-facing seat before leaving.', true, 'Out and about'],
  ['Pram or baby carrier', BAG, DAY, 'Choose what suits your transport and destination.', true, 'Out and about'],
  ['Baby’s clinic card or health booklet', BAG, EARLY, 'Keep it with your travel documents.', true, 'Health and documents'],
  ...parentOptions.filter(row=>basicParentNames.has(row[0])),
  ['Confirm baby’s sleep setup at your destination', TODO, EARLY, '', true, 'At your destination'],
  ['Check feeding and cleaning facilities', TODO, EARLY, '', true, 'At your destination'],
  ['Check airline and carry-on rules if flying', TODO, EARLY, '', true, 'Travel checks'],
  ['Load the last-use items and check keys', TODO, DAY, '', true, 'Before you leave'],
];

const AGES = {
  '1': { label: '1 month', tip: 'Focus on feeds, nappy changes and easy outfit changes. Keep the change kit within reach.', items: [
    ['Extra newborn-size outfit for the day bag', BAG, NIGHT, 'Check the fit before packing.', true, 'Clothes'],
    ['Confirm how you’ll manage feeds in transit', TODO, EARLY, 'Plan stops or easy access to the supplies you already use.', true, 'Travel checks'],
  ] },
  '2': { label: '2 months', tip: 'Recheck clothing and nappy sizes. Keep a change of clothes handy for spills on the move.', items: [
    ['Spare fitted cot sheet', BAG, EARLY, 'Handy for a quick change after a leak.', true, 'Sleep'],
    ['Recheck clothing and nappy sizes', TODO, EARLY, '', true, 'Before you leave'],
  ] },
  '3': { label: '3 months', tip: 'Pack a familiar item for awake time and use the same safe sleep setup away from home.', items: [
    ['Small washable toy for awake time', BAG, EARLY, 'Choose a familiar, age-appropriate toy. Keep the sleep space clear.', true, 'Play'],
    ['Recheck car-seat harness fit', TODO, NIGHT, 'Follow your seat manual.', true, 'Travel checks'],
  ] },
  other: { label: 'Other age', tip: 'Start with your routine at home, then adjust for the trip length, weather and access to laundry.', items: [] },
};

const HOSPITAL = [
  ['Newborn nappies and wipes', BAG, EARLY, 'Ask the maternity unit what they provide.', false, 'Nappy changes'],
  ['Baby vests and sleepsuits', BAG, EARLY, 'Pack a few easy changes and a going-home outfit.', true, 'Clothes'],
  ['Baby socks and hat', BAG, EARLY, 'Pack for the trip home and follow your maternity team’s guidance.', true, 'Clothes'],
  ['Muslins and travel blanket', BAG, EARLY, 'Keep loose blankets out of baby’s sleep space.', true, 'Out and about'],
  ['Feeding supplies agreed with maternity team', BAG, EARLY, 'Check what to bring for your feeding plan.', true, 'Feeding'],
  ['Infant car seat for going home', BAG, NIGHT, 'If travelling by car, fit the seat ahead of time.', true, 'Out and about'],
  ['Maternity notes, ID and hospital paperwork', PARENT, NIGHT, '', true, 'Documents and essentials'],
  ['Maternity pads and spare underwear', PARENT, EARLY, '', false, 'Toiletries and care'],
  ['Loose sleepwear and going-home clothes', PARENT, EARLY, '', true, 'Clothes'],
  ['Slippers, toiletries and towel', PARENT, EARLY, '', true, 'Toiletries and care'],
  ['Nursing bra and breast pads, if using', PARENT, EARLY, '', true, 'Toiletries and care'],
  ['Long charging cable and phone', PARENT, DAY, '', true, 'Documents and essentials'],
  ['Water bottle and snacks for you or your support person', PARENT, NIGHT, '', true, 'Comfort and travel'],
  ['Regular prescribed medication', PARENT, DAY, 'Check your plan with the maternity unit.', true, 'Toiletries and care'],
  ['Support person’s spare top and toiletries', PARENT, EARLY, '', true, 'Comfort and travel'],
  ['Confirm admission details and what the hospital supplies', TODO, EARLY, '', true, 'Hospital arrangements'],
  ['Arrange transport, parking and care for siblings or pets', TODO, EARLY, '', true, 'Hospital arrangements'],
  ['Show your support person where the bags and documents are', TODO, NIGHT, '', true, 'Hospital arrangements'],
];

const GUIDE_HEADINGS = {
  baby: new Map(),
  parent: new Map(),
  todo: new Map(),
};
for (const [name, category, , , , heading] of [...TRAVEL, ...HOSPITAL, ...Object.values(AGES).flatMap(age => age.items)]) {
  GUIDE_HEADINGS[category].set(name.toLowerCase(), heading);
}

function packingHeading(item) {
  return item.heading?.trim() || GUIDE_HEADINGS[item.category]?.get(item.name.toLowerCase()) ||
    (item.category === TODO ? 'Before you leave' : 'Essentials');
}

const SOURCES = [
  ['NHS', 'Hospital bag checklist', 'https://www.nhs.uk/best-start-in-life/pregnancy/preparing-for-labour-and-birth/hospital-bag-checklist/'],
  ['Mediclinic South Africa', 'Packing for hospital', 'https://www.mediclinic.co.za/en/corporate/mediclinicbaby/guide-to-pregnancy-baby-care/preparing-for-childbirth/packing-for-hospital.html'],
  ['American Academy of Pediatrics', 'Flying with baby', 'https://www.healthychildren.org/English/safety-prevention/on-the-go/Pages/Flying-with-Baby.aspx'],
  ['American Academy of Pediatrics', 'Safer sleep for babies', 'https://www.healthychildren.org/English/ages-stages/baby/sleep/Pages/a-parents-guide-to-safe-sleep.aspx'],
  ['CDC Yellow Book', 'Travelling safely with infants and children', 'https://www.cdc.gov/yellow-book/hcp/family-travel/traveling-safely-with-infants-and-children.html'],
  ['CDC Yellow Book', 'Travel and breastfeeding', 'https://www.cdc.gov/yellow-book/hcp/family-travel/travel-and-breastfeeding.html'],
];
