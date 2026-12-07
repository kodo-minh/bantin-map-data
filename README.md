# bantin-map-data

Dữ liệu và script dựng bản đồ cho tác vụ bản tin.

## Tệp
- `vn34.geojson` (34 tỉnh, thành), `jp47.geojson` (47 tỉnh): đã gộp, đảo chiều vòng, đơn giản hóa.
- `countries-50m.json`: biên giới nước (world-atlas 2, phạm vi công cộng).
- `render.mjs`: dựng bản đồ SVG 340x300 từ một tệp spec.
- `package.json`: d3-geo, polylabel, topojson-client, topojson-server (chạy `npm install`).

## Chạy
    npm install
    node render.mjs spec.json out.json [thư_mục_dữ_liệu]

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

## Việc script làm sẵn
Khung và phép chiếu, nước giáp ranh (xám), tỉnh giáp ranh theo topology, đường biên đúng quy tắc 10.4, nhãn đặt bằng polylabel với hộp chữ nằm trọn vùng,
nhãn đỏ sát vùng và đặt trước nhãn cam, vòng đỏ cho vùng cực nhỏ, chấm, sông, biển, chú giải, màu theo biến CSS (sáng/tối).
