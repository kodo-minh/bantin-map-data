# HANDBUILD.md - dựng bản đồ bằng tay (chỉ khi render.mjs lỗi)

**Chỉ đọc tệp này khi `render.mjs` không tải được hoặc chạy lỗi sau khi đã thử đúng cách.**
Bình thường `render.mjs` đã làm sẵn mọi việc dưới đây (khung, phép chiếu, tỉnh và nước giáp ranh, đường biên, nhãn, vòng đỏ, chấm, chú giải, màu).
Quy tắc "vẽ gì, vẽ ở đâu" (tin nào có bản đồ, màu theo ý nghĩa, chấm cam, hội nghị, xung đột hai bên) nằm trong prompt của tác vụ và vẫn áp dụng khi dựng tay.
Nếu một câu ở đây mâu thuẫn với prompt thì theo prompt.

Dữ liệu chỉ tải được từ GitHub và npm. GADM, Overpass, OpenStreetMap và CDN khác thường bị chặn nên đừng thử. API GitHub cũng bị chặn: chỉ dùng `raw.githubusercontent.com` cho kho công khai.

## 1. Cài đặt
- npm (đã kiểm chứng): `world-atlas@2`, `topojson-client@3`, `topojson-server@3`, `topojson-simplify@3`, `d3-geo@3`, `polylabel@2`.
- Dựng bằng một script Node ESM (`build.mjs`) xuất tệp JSON chứa SVG và chú thích từng bản đồ, rồi script tạo trang đọc tệp đó. Làm trong thư mục riêng (scratchpad).
- Chụp kiểm tra bằng Playwright cho Python (gói Node có thể không import được từ scratchpad).

## 2. Biên giới và khung
- Biên giới quốc gia: `world-atlas` (`countries-50m`; `countries-110m` cho bản đồ thế giới).
- Khung theo `d3.geoBounds` phần lãnh thổ chính cộng lề 10-15%: `d3.geoMercator().fitExtent([[0,0],[340,300]], MultiPoint bốn góc khung)`.
- Hai bên đối địch tô hai lớp path riêng. Bản đồ thế giới (chỉ khi bắt buộc): `d3.geoNaturalEarth1` với `fitExtent` trên `Sphere`.
- Mỗi bản đồ là `<svg viewBox="0 0 340 300" role="img" aria-label="...">` trong `<figure class="map">` kèm `<figcaption>` và chú giải.
- Nhãn và khung luôn tính theo 340x300; cỡ chữ trong svg co theo khung hiển thị.

## 3. Tỉnh giáp ranh (dựng tay)
- Topology: `ts.topology({p: fc}, 1e5)` và `tc.neighbors(topology.objects.p.geometries)`.
- Đường biên: `tc.mesh(topology, topology.objects.p, (a, b) => a === b ? giữ(a) : (giữ(a) || giữ(b)))`, với `giữ` là nhóm tỉnh được nhắc cùng các tỉnh giáp ranh. KHÔNG chỉ giữ đường chung với tỉnh được nhắc.
- Vẽ ranh giới đầy đủ (cả đường bao ngoài) của tỉnh được nhắc và mọi tỉnh giáp ranh, nét đủ đậm. Ranh giới tỉnh dùng biến `--prov` (khoảng `#8d8574`), nét khoảng 1,2 điểm ảnh, `vector-effect: non-scaling-stroke`.

## 4. Lỗi dữ liệu Natural Earth
Đa giác có thể ngược chiều khiến d3 coi là phần bù của địa cầu (cả khung bị tô đất liền).
Trước khi vẽ: đảo chiều vòng khi `geoArea > 2π` và bỏ đường chiếm từ 97% khung trở lên. Chụp kiểm tra phải thấy biển và đất liền khác màu rõ.

## 5. Giữ trang nhẹ
MỌI bản đồ gọi `projection.clipExtent([[0,0],[340,300]])` sau khi fit và `d3.geoPath(projection).digits(1)`. Tổng trang dưới khoảng 3 MB. Vẽ trực tiếp svg khi tổng trang dưới 3 MB.

## 6. Vị trí nhãn (polylabel)
Nhãn nằm CĂN GIỮA, cân đối trong phần lãnh thổ của chính nó nhìn thấy trong khung; hộp chữ nằm trọn trong đó, không chạm hay đè vùng khác.
- Cài `polylabel@2`: `polylabel(polygon, 1)`; `polygon` là mảng vòng `[[x,y],...]` theo điểm ảnh khung 340x300, vòng đầu là vòng ngoài, các vòng sau là lỗ. Kết quả là `[x, y]` kèm `distance` = bán kính đường tròn nội tiếp lớn nhất.
- Với mỗi vùng cần nhãn (tỉnh được nhắc, tỉnh giáp ranh, nước láng giềng): chiếu các vòng sang điểm ảnh bằng projection đã fit, cắt theo khung `[0,0,340,300]`, chỉ lấy phần NHÌN THẤY. Vùng nhiều mảnh thì chạy polylabel trên từng mảnh và chọn mảnh có `distance` lớn nhất.
- Hộp chữ: rộng khoảng (số ký tự x cỡ chữ THẬT sẽ vẽ x 0,56), cao khoảng (cỡ chữ x 1,2), tâm tại điểm đó. Phải có đủ 4 góc và 4 trung điểm cạnh nằm trong vùng (kiểm bằng điểm-trong-đa-giác) và không chạm hộp chữ đã đặt.
- Không vừa: thử ứng viên quanh điểm đó (bước 2 điểm ảnh, bán kính tới 0,5 x `distance`, gần điểm polylabel trước), lấy cái đầu tiên vừa. Vẫn không vừa thì hạ cỡ tối đa 1 điểm ảnh (mục 7).
- Không dùng `path.centroid` hay tâm cả nước (lỗi từng gặp: nhãn "Lào" nằm trong Đà Nẵng vì dùng tâm cả nước Lào).
- Đơn vị quá nhỏ (`distance` dưới khoảng 6 điểm ảnh, như Bahrain, Kuwait) mà được nhắc thì đặt nhãn ở chỗ trống gần nhất, không đè vùng đỏ đậm hay chấm. Nước láng giềng, tỉnh không được nhắc mà không vừa thì bỏ nhãn.
- Dùng cùng một hàm cho tỉnh được nhắc, tỉnh giáp ranh và nước láng giềng.
- Nhãn nước hoặc vùng được nhắc mà không vừa thì vẫn phải có nhãn: đặt tại điểm polylabel cỡ 11, cho phép tràn nhẹ sang láng giềng.

## 7. Chữ nhãn dễ đọc (bắt buộc, kể cả trên điện thoại)
Mọi nhãn trên đất liền và vùng tô là CHỮ TRẮNG (`#fff`) kèm VIỀN CHỮ TỐI DÀY (`paint-order: stroke; stroke-linejoin: round`):

| Loại nhãn | Viền | Chữ | Cỡ tối thiểu (khi bản đồ rộng khoảng 340px) |
|---|---|---|---|
| Vùng cam (tỉnh, nước được nhắc) | nâu đen `#2b1600`, dày 4px | đậm 800 | 13 |
| Tỉnh và nước giáp ranh, nước láng giềng | `#1d1b15`, dày 3,4px | đậm 600 | 10,5 |
| Vùng đỏ đậm | đỏ sẫm `#5c0000`, dày 3,4px | đậm 700 | 9,75 (75% nhãn cam) |
| Biển và đại dương | `#07141c` | nghiêng đậm 600, màu `#d4efff` | 10,5 |

- TUYỆT ĐỐI KHÔNG dùng chữ màu cam, hồng, đỏ nhạt hoặc kem đặt trên nền cam, đỏ hay nâu. KHÔNG dùng viền chữ trùng màu nền thẻ (lỗi từng gặp: chữ kem "Cần Thơ" và chữ hồng "Châu Thành" chìm trên nền cam).
- Nhãn không còn chỗ ở cỡ này thì thử hạ tối đa 1 điểm ảnh, vẫn không vừa thì bỏ. Chỉ được bỏ nhãn nước láng giềng và nhãn biển; không được hạ cỡ hay bỏ nhãn vùng được nhắc và nhãn tỉnh giáp ranh.
- Nhãn nước láng giềng: chữ thường, không đậm.

## 8. Nhãn vùng đỏ đậm và thứ tự với nhãn cam
- Nhãn đỏ đặt TRƯỚC nhãn cam và nằm GẦN NHẤT vùng đỏ của nó, kể cả khi vị trí đó nằm giữa vùng cam. KHÔNG dời nhãn đỏ ra xa để nhường chỗ cho nhãn cam.
- Nhãn đỏ KHÔNG ĐÈ lên vùng đỏ, vòng đỏ, chấm cam hay nhãn khác; ưu tiên nằm trong cùng nước/tỉnh.
- Nhãn cam đặt SAU nhãn đỏ bằng hàm polylabel: đưa vùng đỏ vào làm lỗ của đa giác cam rồi loại các ứng viên chạm hộp nhãn đỏ, vòng đỏ hoặc chấm cam.
- Cách làm nhãn ĐỎ (không dùng polylabel vì cần SÁT vùng đỏ): mặt nạ vùng (cộng đĩa bán kính khoảng 11 điểm ảnh nếu có vòng đỏ); xét ứng viên trên lưới bước 2, xếp theo khoảng cách từ tâm hộp chữ tới ô vùng gần nhất tăng dần (phạt 25 điểm nếu hộp chữ không trọn trong nước/tỉnh cha); chọn ứng viên đầu tiên có hộp chữ không chạm mặt nạ (lề 2 điểm ảnh), không chồng nhãn khác và nằm trong khung. Thêm lề khoảng 3 điểm ảnh quanh hộp nhãn đỏ trước khi đặt nhãn cam.
- Vùng nhỏ (hộp bao dưới khoảng 12 điểm ảnh): vẽ thêm đường nối mảnh (khoảng 0,7 điểm ảnh, màu `--hgt`, dưới chữ) từ hộp chữ tới ô gần nhất của đúng vùng đó.
- Nhiều vùng đỏ thì đặt lần lượt từng nhãn, mỗi nhãn tránh hộp của các nhãn đã đặt.
- Nhãn đỏ đặt BÊN TRONG vùng khi cạnh nhỏ hơn của hộp bao vùng (điểm ảnh khung 340x300) >= 26; nhỏ hơn thì đặt bên ngoài kèm đường nối.

## 9. Thứ tự đặt nhãn (làm bằng code, không chỉnh tay)
1. Mặt nạ vùng đỏ đậm (kèm đĩa vòng đỏ) và vị trí chấm cam; bỏ chấm nào che toàn bộ hoặc hầu hết vùng nhỏ hoặc nằm ngoài vùng đỏ khi đã có vùng đỏ.
2. Nhãn vùng đỏ đậm (sát vùng đỏ).
3. Nhãn nước/tỉnh được nhắc (cam, cỡ 13, polylabel, sau nhãn đỏ).
4. Nhãn tỉnh giáp ranh (phải đặt được; không vừa thì hạ tối đa 1 điểm ảnh hoặc dùng chỗ trống gần nhất trong tỉnh).
5. Nhãn nước láng giềng (chỉ khi hộp chữ trọn trong phần nhìn thấy).
6. Tên biển, đại dương.

Dùng đúng cỡ chữ sẽ vẽ khi ước lượng hộp chữ. Mọi nhãn: không chồng hộp chữ đã đặt, không chồng điểm đánh dấu hay vùng đỏ đậm, nằm trọn trong khung 340x300.

## 10. Màu và kỹ thuật SVG
- Mọi màu là biến CSS (chỉ chế độ tối); đất liền và biển phải phân biệt rõ; màu đường biên đủ sáng trên đất liền tối.
- Biến chính: `--hl` (cam, nơi được nhắc), `--hl2` (xanh lục lam, bên thứ hai), `--hg` và `--hgo` (`#C00000`, vùng đỏ đậm và viền cùng màu), `--hgt` (`#ff8f8f`, đường nối nhãn), `--ring` (vòng đỏ, ví dụ `#ff5a4a`, nét khoảng 3,6, `fill: none`, class `hgr`), `--fc` (nước giáp ranh, ví dụ `#343a3d`), `--mk` (chấm cam đỏ), `--prov` (ranh giới tỉnh).
- Nhãn theo mục 7 (chữ trắng viền tối dày, KHÔNG viền màu nền thẻ), không dùng hình viên thuốc.
- Vòng đỏ chỉ cho khu vực cực nhỏ (hộp bao nhỏ hơn khoảng 3 điểm ảnh): bán kính khoảng 9 điểm ảnh, nét đậm khoảng 3,6. Vùng từ 4 điểm ảnh trở lên đã thấy được thì KHÔNG vẽ vòng.
- Phường, xã nhỏ: làm thưa các điểm cách nhau dưới khoảng 0,004 độ trước khi vẽ.

## 11. Dự phòng Việt Nam khi không lấy được `vn34.geojson`
Tải Natural Earth admin-1 (mục 13), ghép bằng `properties.gn_name` (bỏ tiền tố "Tinh", "Thanh Pho", "Huyen", bỏ dấu) theo bảng dưới, `topojson-client` `merge` theo tên tỉnh mới, kiểm tra ra đúng 34 tỉnh.

Bảng 63 -> 34 (Nghị quyết 202/2025/QH15): Tuyên Quang = Hà Giang + Tuyên Quang; Lào Cai = Yên Bái + Lào Cai; Thái Nguyên = Bắc Kạn + Thái Nguyên; Phú Thọ = Vĩnh Phúc + Hòa Bình + Phú Thọ; Bắc Ninh = Bắc Giang + Bắc Ninh; Hải Phòng = Hải Dương + Hải Phòng; Hưng Yên = Thái Bình + Hưng Yên; Ninh Bình = Hà Nam + Nam Định + Ninh Bình; Quảng Trị = Quảng Bình + Quảng Trị; Đà Nẵng = Quảng Nam + Đà Nẵng; Quảng Ngãi = Kon Tum + Quảng Ngãi; Gia Lai = Bình Định + Gia Lai; Khánh Hòa = Ninh Thuận + Khánh Hòa; Lâm Đồng = Đắk Nông + Bình Thuận + Lâm Đồng; Đắk Lắk = Phú Yên + Đắk Lắk; Đồng Nai = Bình Phước + Đồng Nai; TP HCM = Bà Rịa - Vũng Tàu + Bình Dương + TP HCM; Tây Ninh = Long An + Tây Ninh; Đồng Tháp = Tiền Giang + Đồng Tháp; Vĩnh Long = Bến Tre + Trà Vinh + Vĩnh Long; Cần Thơ = Sóc Trăng + Hậu Giang + Cần Thơ; Cà Mau = Bạc Liêu + Cà Mau; An Giang = Kiên Giang + An Giang; giữ nguyên: Hà Nội, Huế, Lai Châu, Điện Biên, Sơn La, Lạng Sơn, Quảng Ninh, Thanh Hóa, Nghệ An, Hà Tĩnh, Cao Bằng.

Vùng (Nghị quyết 252/2025/QH15) lấy từ `properties.region` của `vn34.geojson`. Không dùng tên vùng cũ "Bắc Trung Bộ và Duyên hải miền Trung"; không đặt "Nam Trung Bộ" hay "Tây Nguyên" làm vùng riêng.

## 12. Dự phòng Nhật Bản khi không lấy được `jp47.geojson`
Lọc `properties.admin` = "Japan" từ Natural Earth admin-1. Khớp tên theo `name_ja`, `name` (có dấu trường âm như Ōsaka, Hokkaidō) hoặc tên bỏ dấu và hậu tố 県/府/都/道. Không được nữa thì bỏ bản đồ các tin đó (lỗi thật).

## 13. Dữ liệu Natural Earth khác
- Tỉnh/bang của nước khác Việt Nam, Nhật Bản (vùng đỏ đậm trên bản đồ nước) và dự phòng: Natural Earth 10m admin-1 (khoảng 40 MB, phạm vi công cộng): `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson`. CHỈ tải khi thật cần (nếu có `ne_admin1_lite.geojson` trong kho thì dùng bản đó trước). Lọc theo `properties.admin` và tên. Khi tra theo tên, khớp CẢ `properties.name` LẪN `properties.gn_name` (có nơi chỉ khớp bằng `name`, ví dụ Donetsk và Luhansk của Ukraine); không khớp cả hai thì in danh sách tên có trong nước đó để chọn đúng, không bỏ vùng.
- Sông (chỉ khi bài nêu tên sông; nếu có `ne_rivers_lite.geojson` thì dùng bản đó trước): `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson`, lọc theo `properties.name` hoặc `name_en` (kể cả tên không dấu, Red River = sông Hồng, Mekong = sông Mê Công), sông nhiều đoạn thì vẽ mọi đoạn cùng tên, cắt vào khung. KHÔNG tải tệp hồ, KHÔNG vẽ hồ.
- Tên biển và đại dương do người soạn đặt bằng tiếng Việt (hoặc từ `ne_10m_geography_marine_polys.geojson`).
