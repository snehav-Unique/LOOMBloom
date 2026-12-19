const textureScores = {
  "l_checks": {
    "cotton": 0.2062,
    "mixed": 0.425,
    "silk": 0.3688
  },
  "l_cotton_yardage": {
    "cotton": 0.4125,
    "mixed": 0.3625,
    "silk": 0.225
  },
  "l_gadwal_blue_premium": {
    "cotton": 0.35,
    "mixed": 0.3625,
    "silk": 0.2875
  },
  "l_gadwal_blue_slow": {
    "cotton": 0.2312,
    "mixed": 0.4438,
    "silk": 0.325
  },
  "l_gadwal_checks_small": {
    "cotton": 0.4188,
    "mixed": 0.425,
    "silk": 0.1562
  },
  "l_ikat": {
    "cotton": 0.3062,
    "mixed": 0.5875,
    "silk": 0.1062
  },
  "l_ilkal": {
    "cotton": 0.0938,
    "mixed": 0.375,
    "silk": 0.5312
  },
  "l_ilkal2": {
    "cotton": 0.1375,
    "mixed": 0.6188,
    "silk": 0.2438
  },
  "l_jamdani": {
    "cotton": 0.2188,
    "mixed": 0.3062,
    "silk": 0.475
  },
  "l_kanchi": {
    "cotton": 0.2938,
    "mixed": 0.3625,
    "silk": 0.3438
  },
  "l_mangalagiri": {
    "cotton": 0.3375,
    "mixed": 0.275,
    "silk": 0.3875
  },
  "l_tussar": {
    "cotton": 0.425,
    "mixed": 0.3438,
    "silk": 0.2312
  },
  "saree_1": {
    "cotton": 0.4062,
    "mixed": 0.4562,
    "silk": 0.1375
  },
  "saree_10": {
    "cotton": 0.4688,
    "mixed": 0.3375,
    "silk": 0.1938
  },
  "saree_11": {
    "cotton": 0.4438,
    "mixed": 0.4438,
    "silk": 0.1125
  },
  "saree_12": {
    "cotton": 0.5188,
    "mixed": 0.275,
    "silk": 0.2062
  },
  "saree_13": {
    "cotton": 0.5,
    "mixed": 0.3938,
    "silk": 0.1062
  },
  "saree_14": {
    "cotton": 0.3812,
    "mixed": 0.4812,
    "silk": 0.1375
  },
  "saree_15": {
    "cotton": 0.2812,
    "mixed": 0.575,
    "silk": 0.1438
  },
  "saree_16": {
    "cotton": 0.2625,
    "mixed": 0.625,
    "silk": 0.1125
  },
  "saree_17": {
    "cotton": 0.3938,
    "mixed": 0.5562,
    "silk": 0.05
  },
  "saree_18": {
    "cotton": 0.2938,
    "mixed": 0.6312,
    "silk": 0.075
  },
  "saree_19": {
    "cotton": 0.2125,
    "mixed": 0.6188,
    "silk": 0.1688
  },
  "saree_2": {
    "cotton": 0.4062,
    "mixed": 0.5625,
    "silk": 0.0312
  },
  "saree_20": {
    "cotton": 0.4062,
    "mixed": 0.525,
    "silk": 0.0688
  },
  "saree_21": {
    "cotton": 0.3312,
    "mixed": 0.6438,
    "silk": 0.025
  },
  "saree_22": {
    "cotton": 0.175,
    "mixed": 0.725,
    "silk": 0.1
  },
  "saree_23": {
    "cotton": 0.425,
    "mixed": 0.525,
    "silk": 0.05
  },
  "saree_24": {
    "cotton": 0.4688,
    "mixed": 0.4875,
    "silk": 0.0438
  },
  "saree_25": {
    "cotton": 0.3688,
    "mixed": 0.4812,
    "silk": 0.15
  },
  "saree_26": {
    "cotton": 0.375,
    "mixed": 0.575,
    "silk": 0.05
  },
  "saree_27": {
    "cotton": 0.4562,
    "mixed": 0.525,
    "silk": 0.0188
  },
  "saree_28": {
    "cotton": 0.4438,
    "mixed": 0.55,
    "silk": 0.0062
  },
  "saree_29": {
    "cotton": 0.375,
    "mixed": 0.5312,
    "silk": 0.0938
  },
  "saree_3": {
    "cotton": 0.2125,
    "mixed": 0.65,
    "silk": 0.1375
  },
  "saree_30": {
    "cotton": 0.425,
    "mixed": 0.4938,
    "silk": 0.0812
  },
  "saree_31": {
    "cotton": 0.325,
    "mixed": 0.575,
    "silk": 0.1
  },
  "saree_32": {
    "cotton": 0.4062,
    "mixed": 0.4875,
    "silk": 0.1062
  },
  "saree_33": {
    "cotton": 0.3188,
    "mixed": 0.5562,
    "silk": 0.125
  },
  "saree_34": {
    "cotton": 0.5,
    "mixed": 0.425,
    "silk": 0.075
  },
  "saree_35": {
    "cotton": 0.2938,
    "mixed": 0.3125,
    "silk": 0.3938
  },
  "saree_36": {
    "cotton": 0.4125,
    "mixed": 0.5188,
    "silk": 0.0688
  },
  "saree_37": {
    "cotton": 0.4625,
    "mixed": 0.4562,
    "silk": 0.0812
  },
  "saree_38": {
    "cotton": 0.5062,
    "mixed": 0.4188,
    "silk": 0.075
  },
  "saree_39": {
    "cotton": 0.2812,
    "mixed": 0.2062,
    "silk": 0.5125
  },
  "saree_4": {
    "cotton": 0.35,
    "mixed": 0.5188,
    "silk": 0.1312
  },
  "saree_40": {
    "cotton": 0.5312,
    "mixed": 0.4438,
    "silk": 0.025
  },
  "saree_41": {
    "cotton": 0.575,
    "mixed": 0.4,
    "silk": 0.025
  },
  "saree_42": {
    "cotton": 0.4812,
    "mixed": 0.2625,
    "silk": 0.2562
  },
  "saree_43": {
    "cotton": 0.2312,
    "mixed": 0.3812,
    "silk": 0.3875
  },
  "saree_44": {
    "cotton": 0.3375,
    "mixed": 0.4562,
    "silk": 0.2062
  },
  "saree_45": {
    "cotton": 0.25,
    "mixed": 0.5375,
    "silk": 0.2125
  },
  "saree_46": {
    "cotton": 0.3188,
    "mixed": 0.5125,
    "silk": 0.1688
  },
  "saree_47": {
    "cotton": 0.3625,
    "mixed": 0.3875,
    "silk": 0.25
  },
  "saree_48": {
    "cotton": 0.2812,
    "mixed": 0.6125,
    "silk": 0.1062
  },
  "saree_49": {
    "cotton": 0.4,
    "mixed": 0.3188,
    "silk": 0.2812
  },
  "saree_5": {
    "cotton": 0.425,
    "mixed": 0.3875,
    "silk": 0.1875
  },
  "saree_50": {
    "cotton": 0.4875,
    "mixed": 0.3688,
    "silk": 0.1438
  },
  "saree_51": {
    "cotton": 0.275,
    "mixed": 0.425,
    "silk": 0.3
  },
  "saree_52": {
    "cotton": 0.3812,
    "mixed": 0.3688,
    "silk": 0.25
  },
  "saree_53": {
    "cotton": 0.45,
    "mixed": 0.3438,
    "silk": 0.2062
  },
  "saree_54": {
    "cotton": 0.425,
    "mixed": 0.1938,
    "silk": 0.3812
  },
  "saree_55": {
    "cotton": 0.4375,
    "mixed": 0.3625,
    "silk": 0.2
  },
  "saree_56": {
    "cotton": 0.3312,
    "mixed": 0.3,
    "silk": 0.3688
  },
  "saree_57": {
    "cotton": 0.2125,
    "mixed": 0.375,
    "silk": 0.4125
  },
  "saree_58": {
    "cotton": 0.2562,
    "mixed": 0.5125,
    "silk": 0.2312
  },
  "saree_59": {
    "cotton": 0.325,
    "mixed": 0.5312,
    "silk": 0.1438
  },
  "saree_6": {
    "cotton": 0.3312,
    "mixed": 0.4812,
    "silk": 0.1875
  },
  "saree_60": {
    "cotton": 0.3688,
    "mixed": 0.5438,
    "silk": 0.0875
  },
  "saree_61": {
    "cotton": 0.4875,
    "mixed": 0.375,
    "silk": 0.1375
  },
  "saree_62": {
    "cotton": 0.3,
    "mixed": 0.5375,
    "silk": 0.1625
  },
  "saree_63": {
    "cotton": 0.2125,
    "mixed": 0.4562,
    "silk": 0.3312
  },
  "saree_64": {
    "cotton": 0.2812,
    "mixed": 0.375,
    "silk": 0.3438
  },
  "saree_65": {
    "cotton": 0.45,
    "mixed": 0.4812,
    "silk": 0.0688
  },
  "saree_66": {
    "cotton": 0.3438,
    "mixed": 0.5,
    "silk": 0.1562
  },
  "saree_67": {
    "cotton": 0.35,
    "mixed": 0.5375,
    "silk": 0.1125
  },
  "saree_68": {
    "cotton": 0.3812,
    "mixed": 0.525,
    "silk": 0.0938
  },
  "saree_69": {
    "cotton": 0.3125,
    "mixed": 0.5125,
    "silk": 0.175
  },
  "saree_7": {
    "cotton": 0.2062,
    "mixed": 0.45,
    "silk": 0.3438
  },
  "saree_70": {
    "cotton": 0.425,
    "mixed": 0.5438,
    "silk": 0.0312
  },
  "saree_8": {
    "cotton": 0.425,
    "mixed": 0.3312,
    "silk": 0.2438
  },
  "saree_9": {
    "cotton": 0.3625,
    "mixed": 0.3812,
    "silk": 0.2562
  }
};
