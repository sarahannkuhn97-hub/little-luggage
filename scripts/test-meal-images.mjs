import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const ctx={document:{addEventListener(){}}};
vm.runInNewContext(readFileSync('app/meals.js','utf8'),ctx);
export const pictures=[];
const sheets={
  "hearty": "Hamburgers|Hot dogs|Chicken wraps|Beef tacos|Beef stew|Oxtail stew|Potjiekos|Shepherd’s pie|Lamb chops|Spare ribs|Roast beef|Chicken schnitzel|Grilled salmon|Fish & chips|Prawns|Calamari",
  "home": "Chicken curry|Lamb curry|Bunny chow|Butter chicken|Bobotie|Boerewors rolls|Pap en wors|Biryani|Lasagne|Mac & cheese|Chicken Alfredo|Meatballs|Stir-fry|Ramen|Egg fried rice|Sushi",
  "light": "Scrambled eggs|Omelette|Avocado toast|Eggs Benedict|Waffles|French toast|Croissants|Muffins|Cornflakes|Yoghurt & granola|Fruit salad|Berry smoothie|Greek salad|Chicken Caesar salad|Potato salad|Quiche",
  "little": "Carrot purée|Pea purée|Apple purée|Mashed banana|Avocado|Baby rice cereal|Formula|Steamed vegetables|Chicken nuggets|Fish fingers|Mashed potatoes|Cheese & crackers|Banana|Apple slices|Mixed berries|Watermelon",
  "garden": "Hummus|Falafel|Chickpea curry|Dhal|Sosaties|Chilli con carne|Nachos|Burritos|Rice|Roast potatoes|Baked potato|Fries|Roast vegetables|Broccoli|Corn on the cob|Baked beans",
  "treats": "Chicken pie|Sausage rolls|Samoosas|Vetkoek|Biltong|Scones|Rusks|Popcorn|Chocolate cake|Cookies|Ice cream|Brownies|Malva pudding|Milk tart|Cheesecake|Banana bread",
  "food": "Bacon and eggs|Porridge|Pancakes|Sandwiches|Spaghetti bolognese|Braai|Soup|Roast chicken|Pizza"
};
for(const [sheet,titles] of Object.entries(sheets)){
  const path='meal-'+sheet+(sheet==='food'?'.png':'.jpg');
  assert.ok(readFileSync('app/'+path).length>1000);
  titles.split('|').forEach((title,i)=>{
    const html=ctx.mealPicture(title);
    assert.ok(html.includes(path),title+' got '+html);
    assert.ok(html.includes(sheet==='food'?'food-'+i:'col-'+(i%4)+' row-'+Math.floor(i/4)),title+' got '+html);
    pictures.push({sheet,title,html});
  });
}
for(const [alias,title] of Object.entries({'oxtails':'Oxtail stew','Ox-tail potjie':'Oxtail stew','Chicken burger':'Hamburgers',
 'Boerie roll':'Boerewors rolls','Beesstert':'Oxtail stew','Tamatiebredie':'Beef stew','Macaroni and cheese':'Mac & cheese',
 'MELKTERT':'Milk tart','chicken & mushroom pie':'Chicken pie','veggie burgers':'Hamburgers','fish sosaties':'Sosaties'}))
 assert.equal(ctx.mealPicture(alias),ctx.mealPicture(title),alias);
assert.equal(ctx.mealPicture('pineapple surprise'),'');
assert.equal(pictures.length,105);
console.log('PASS 105 meal images, aliases, priority and fallback');
