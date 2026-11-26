/* ==========================================================
   CẤU HÌNH ALBUM — sửa file này để thay bằng ảnh thật.

   Cách thay ảnh:
   1. Bỏ ảnh vào thư mục  images/  (nên là .webp hoặc .jpg,
      cắt vuông, khoảng 800×800px, dưới 150KB để tải nhanh).
   2. Đổi "src" bên dưới thành tên file, ví dụ "images/di-bien.webp".
   3. (Tùy chọn) "tone" là màu nền phía sau khi ảnh đang hiện.
   4. Sửa "caption" (dòng viết tay dưới ảnh) và "note" (mặt sau).

   Có thể thêm/bớt ảnh tùy ý, album tự đếm lại.
   ========================================================== */
window.ALBUM_CONFIG = {
  photos: [
    {
      src: "images/07-mat-xinh.jpg",
      tone: "#EBD3BF",
      alt: "Ảnh tự sướng cận mặt, chu môi",
      caption: "=))) dcm t chịu",
      date: "",
      note: "coi mặt phê chưa -))"
    },
    {
      src: "images/08-van-nghe.jpg",
      tone: "#E9DBA9",
      alt: "Nhóm bạn ngồi thiền trên sân khấu văn nghệ, phía sau là quạt lụa vàng",
      caption: "má ưng đi tập vn qá ní",
      date: "",
      note: "tuất"
    },
    {
      // Video: "src" là ảnh bìa, "preview" là đoạn ngắn tự chạy không tiếng,
      // "video" là bản đầy đủ có tiếng, mở khi bấm nút ▶.
      src: "images/09-cho-poster.jpg",
      preview: "images/09-cho-preview.mp4",
      video: "images/09-cho.mp4",
      tone: "#E8D2B8",
      alt: "Video mấy chú chó tóc mái",
      caption: "=)))",
      date: "",
      note: "m đá tuất nhìn nhìn cái dell ma"
    }
  ],

  card: {
    defaultMessage:
      "Cảm ơn vì đã có mặt, kể cả những hôm chẳng có gì đặc biệt. Năm sau vẫn đi tiếp nhé.",
    suggestions: [
      { label: "Cảm ơn", text: "Cảm ơn vì đã có mặt, kể cả những hôm chẳng có gì đặc biệt. Năm sau vẫn đi tiếp nhé." },
      { label: "Ăn khuya", text: "Mấy chuyện dở hơi của tụi mình kể bao nhiêu lần vẫn thấy vui. Giữ sức khỏe để còn đi ăn khuya tiếp." },
      { label: "Đường ngắn", text: "Không hay nói ra, nhưng có bạn đi cùng thì đường nào cũng thấy ngắn lại." }
    ]
  }
};
