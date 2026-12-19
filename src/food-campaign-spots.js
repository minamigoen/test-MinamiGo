// Separate display-only join to the app's existing dining layer. No mutation of
// the source catalog, upstream feeds, coordinates, or permissions. Official
// participant search (Minami area) and prefectural register compared 2026-12-19.
// Entries with unverified identity or addresses are intentionally left out.
const matches=new Map([
 ['minamimeshi-0000000002',['A','ラトリエあべ','美波町山河内字なか26']],
 ['minamimeshi-0000000004',['A','お食事処むらかみ','美波町奥河内字弁才天68-1']],
 ['minamimeshi-0000000007',['A','味一','美波町奥河内字寺前493-6(道の駅日和佐内)']],
 ['minamimeshi-0000000008',['A','お好み焼き 天花','美波町奥河内字寺前239-1']],
 ['iron',['A','阿波尾鶏中華そば 藍庵','美波町奥河内字寺前229-1']],
 ['minamimeshi-0000000033',['A','Café Dorothy','美波町北河内字本村378-2']],
 ['minamimeshi-0000000027',['B','てこ屋','美波町日和佐浦41-1']],
 ['minamimeshi-0000000039',['C','喫茶店HOLBOX','美波町奥河内字弁才天76-1 2階']],
]);
const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\s\u200b-\u200f]/g,'').replace(/[−―ｰ]/g,'-');
export function couponTypeForSpot(spot){
 if(!spot||spot.category!=='food')return '';
 const match=matches.get(spot.id);
 return match&&norm(spot.name)===norm(match[1])&&norm(spot.address)===norm(match[2])?match[0]:'';
}
