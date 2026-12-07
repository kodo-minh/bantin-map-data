# bantin-map-data

Dữ liệu và script dựng bản đồ cho tác vụ bản tin.

## Tệp
- `vn34.geojson` (34 tỉnh, thành), `jp47.geojson` (47 tỉnh): đã gộp, đảo chiều vòng, đơn giản hóa.
- `countries-50m.json`: biên giới nước (world-atlas 2, phạm vi công cộng).
- `render.mjs`: dựng bản đồ SVG 340x300 từ một tệp spec.
- `build_page.mjs`: dựng trang bản tin từ `news.json` (không cần npm install).
- `check_news.mjs`: kiểm tra `news.json` trước khi dựng trang (không cần npm install).
- `HANDBUILD.md`: quy tắc dựng bản đồ bằng tay, chỉ đọc khi `render.mjs` lỗi.
- `ne_admin1_lite.geojson` (khoảng 2,8 MB): tỉnh, bang cấp 1 của 41 nước, vùng hay gặp trong tin (Natural Earth 10m, đã đơn giản hóa và sửa chiều vòng). Thuộc tính: `admin`, `name`, `name_en`, `name_vi`, `gn_name`, `iso_3166_2`. Palestine tách thành `admin` "Gaza Strip" và "West Bank".
- `ne_rivers_lite.geojson` (khoảng 0,5 MB): sông lớn (Natural Earth 10m, scalerank tới 6, không có hồ). Thuộc tính: `name`, `name_en`, `name_vi`. Sông Hồng là "Hong" hoặc "Red", Mê Công là "Mekong" hoặc "Lancang".
- `package.json`, `package-lock.json`: d3-geo, polylabel, topojson-client, topojson-server (phiên bản đã khóa).
- `LICENSE` (giấy phép script), `NOTICE` (nguồn và giấy phép dữ liệu).

## Chạy
    npm ci --ignore-scripts
    node render.mjs spec.json out.json [thư_mục_dữ_liệu]

`npm ci` cài đúng phiên bản trong `package-lock.json`; `--ignore-scripts` không chạy mã cài đặt của gói.

`out.json` = `{ css, maps:[{ id, figure, svg, bytes, ms, report } | { id, error }] }`.
Chèn `css` một lần vào trang; mỗi `figure` là `<figure class="map">` có svg, chú thích, chú giải.
`report` liệt kê nhãn hoặc chấm bị bỏ, để người dựng trang xử lý (không đưa vào bản tin).

## Spec (mảng các bản đồ)
Tỉnh Việt Nam hoặc Nhật Bản:
    {"id":"m1","type":"province","dataset":"vn","mentioned":["Khánh Hòa"],
     "red":[{"label":"Nha Trang","file":"ward.geojson"}],      // phường/xã/thành phố tô đỏ đậm (GeoJSON), hoặc {"label":"..","province":"Cần Thơ"}
     "dots":[{"lon":109.2,"lat":12.2,"name":"cầu"}],           // chấm cam; tự bỏ nếu quy tắc 10.1 không cho
     "seas":[{"name":"Biển Đông","lon":110.6,"lat":12}],
     "rivers":[{"name":"Red","label":"sông Hồng","file":"red.geojson"}],
     "labels":{"Kagoshima":"Kagoshima"},                        // đổi chữ nhãn (khóa là tên trong dữ liệu)
     "caption":"...","alt":"...","margin":0.47}
`dataset`: `vn` hoặc `jp`. Tên tỉnh Nhật khớp theo `name` (Ōsaka, Hokkaidō), `name_ja` hoặc tên bỏ dấu và hậu tố.
Nước: `{"id":"m2","type":"country","highlight":["Germany"],"highlight2":["Ukraine"],"caption":"..."}`
(tên theo world-atlas hoặc tên tiếng Việt có sẵn; `red` dùng được cho tỉnh/bang; `keepAll:true` giữ lãnh thổ hải ngoại; `box:[w,s,e,n]` ép khung).
Thế giới: `type:"world"`.

Lọc thẳng từ tệp lớn bằng `where` (dùng được trong `red` và `rivers`, không cần tự cắt tệp):
    "red":[{"label":"Quảng Đông","file":"ne_admin1_lite.geojson","where":{"admin":"China","name":"Guangdong"}}]
    "rivers":[{"name":"Red","label":"sông Hồng","file":"ne_rivers_lite.geojson","where":{"name":["Hong","Red"]}}]
Khóa `name` khớp `name`, `name_en`, `name_vi` hoặc `gn_name` (bỏ dấu, không phân biệt hoa thường); giá trị có thể là mảng. Không khớp thì `error` liệt kê tên có sẵn của nước đó.
Nước không có trong `ne_admin1_lite.geojson` thì tải Natural Earth admin-1 đầy đủ (HANDBUILD.md mục 13) rồi dùng cùng cú pháp `where`.

## Việc script làm sẵn
Khung và phép chiếu, nước giáp ranh (xám), tỉnh giáp ranh theo topology, đường biên đúng quy tắc 10.4, nhãn đặt bằng polylabel với hộp chữ nằm trọn vùng,
nhãn đỏ sát vùng và đặt trước nhãn cam, vòng đỏ cho vùng cực nhỏ, chấm, sông, biển, chú giải, màu theo biến CSS (chế độ tối).

## news.json
`node build_page.mjs news.json out.json page.html` (không cần npm install). `out.json` là kết quả của `render.mjs` (truyền `-` nếu không có bản đồ).

```json
{"kind":"sáng|tối","runAt":"7/12/2026 17:07 (giờ Tokyo)","desc":"mô tả ngắn",
 "items":[{"group":1,"title":"...","priority":1,
   "sources":[{"name":"VnExpress","time":"7/12 16:10","url":"https://..."}],
   "summary":"5 câu (tin một báo)",
   "common":"thông tin chung (tin gộp, thay cho summary)","extra":[{"src":"Tên báo","text":"bổ sung"}],
   "maps":["id bản đồ trong spec.json"]}],
 "footer":["dòng nguồn dữ liệu"]}
```
`items` đã sắp theo nhóm (group 1-4: IT AI; Kinh tế - Tài chính; Xã hội; Khác) rồi theo giờ, mới nhất trước.
Script tự đánh số, tạo thẻ ưu tiên, nút nhảy nhóm, khối giải thích thẻ, dòng báo thiếu tin, bố cục một cột tối.
Bản đồ lỗi hoặc thiếu id thì bỏ bản đồ đó và ghi vào `warnings`.

## check_news.mjs (kiểm tra trước khi dựng trang)
`node check_news.mjs news.json [out.json]`. Tham số thứ hai (tùy chọn) là `out.json` của `render.mjs` hoặc `spec.json`, để kiểm tra id bản đồ.
In một dòng JSON `{ok, errors, warnings, stats}` và thoát với mã 1 nếu có `errors`.

`errors` (phải sửa rồi chạy lại):
- `runAt` không đúng dạng "7/12/2026 17:07 (giờ Tokyo)", `kind` không khớp giờ chạy (trước 13:00 là "sáng").
- Nhóm ngoài 1-4, sắp sai thứ tự nhóm, trong nhóm không xếp mới nhất trước; vượt 5/5/5/10 tin mỗi nhóm hoặc 25 tin tổng.
- Giờ đăng không đúng dạng "7/12 16:10", cách giờ chạy quá 12 giờ hoặc sau giờ chạy.
- URL không phải https, không thuộc 8 tên miền được phép, tên nguồn lạ, URL trùng giữa các tin.
- Tin một báo không đúng 5 câu; tin gộp không có 4-5 câu thông tin chung; câu dài quá 30 từ (không tính phiên âm IPA); câu không kết thúc bằng dấu chấm; có dấu chấm phẩy; có chú thích "trọng âm theo quy tắc chung, chưa kiểm chứng".

`warnings` (nên xem lại): nhóm thiếu tin, thiếu footer, tên nguồn không khớp tên miền, có thể thiếu chi tiết cụ thể, bản đồ dựng lỗi hoặc không dùng, nhiều nguồn nhưng dùng `summary`.

Phiên âm IPA được loại bằng biểu thức `/\/[^\/\d]+\//g` trước khi đếm câu và từ.

## HANDBUILD.md
Chứa quy tắc dựng bản đồ bằng tay (khung, nhãn polylabel, nhãn đỏ, tỉnh giáp ranh, dự phòng Việt Nam và Nhật Bản). Chỉ đọc khi `render.mjs` không tải được hoặc chạy lỗi.
