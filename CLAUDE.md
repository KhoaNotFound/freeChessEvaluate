phần mềm đánh giá nước đi cờ vua
mỗi trận đánh trên chess.com, tôi sẽ tải danh sách nước đi như trong file mẫu về và upload cho app 
dùng supabase để lưu lại các ván cờ
chưa biết sử dụng model nào để thực hiện đánh giá 
chạy trên github page
sau khi upload ván cờ xong, hiển thị bàn cờ vua
có các nút:
 - nước tiếp theo (của từng người chơi chứ không phải 1 lượt chơi của cả 2 người )
 - nước trước đó (tương tự)
 - đi đến cuối ván cờ: đến nước cuối cùng, phân định thắng thua hoà
 - đi đến đầu ván cờ: tương tự
mỗi nước đi, ai model sẽ đánh giá nước đi đó như 1 nhà phê bình, kiện tướng cờ vua thực thụ
 - có thêm nút best, để show ra nước đi tốt nhất với thế cờ đó
 - tôi được dùng chuột để di chuyển quân cờ thoải mái, và mỗi khi tôi di chuyển, máy tính cũng đánh giá nước đi 
